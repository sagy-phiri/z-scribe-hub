import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

import { extractQuestionItems } from "./lib/json-salvage.ts";
import { markSchemeSliceFor } from "./lib/question-chunks.ts";
import { compactTaxonomy, contentPointsFor, taxonomyPromptBlock } from "./lib/taxonomy-compact.ts";
import { SYLLABI } from "./lib/syllabi.ts";
import { geminiJson, GeminiApiError } from "./lib/lovable-ai.server.ts";

const UNSORTED = "UNSORTED";

const SYSTEM_PROMPT = `You extract exam questions and classify them.

You get: (1) a SUBTOPIC LIST as lines "SUBTOPIC_CODE|TOPIC_CODE|Title", (2) ONE question block from a past paper, (3) the matching slice of the markers' report / mark scheme.

Rules:
- Output every discrete sub-part (1(a), 1(b)(i), ...). If the block has no sub-parts, output one object.
- topic_code and subtopic_code MUST be copied from the SUBTOPIC LIST. Never invent codes.
- mark_scheme_answer: the accepted answer/marking points for that sub-part, distilled from the report.
- max_marks: integer.
- has_diagram: true if the sub-part depends on a figure/graph/table image; then give diagram_bbox as fractions of the page {"x0","y0","x1","y1"} tightly around the figure, else null.
- assessment_objective: AO1 (recall), AO2 (application) or AO3 (analysis/evaluation).

Return ONLY JSON: {"questions":[{"question_number":"1(a)","question_text":"...","max_marks":2,"mark_scheme_answer":"...","topic_code":"...","subtopic_code":"...","assessment_objective":"AO1","has_diagram":false,"diagram_bbox":null}]}`;

const inputQuestionSchema = z
  .union([
    z
      .string()
      .trim()
      .min(1)
      .max(24_000)
      .transform((text) => ({
        id: undefined,
        number: undefined,
        text,
        marks: undefined,
        page: undefined,
      })),
    z
      .object({
        id: z.string().max(120).optional(),
        question_id: z.string().max(120).optional(),
        question_number: z.string().max(80).optional(),
        number: z.string().max(80).optional(),
        question_text: z.string().max(24_000).optional(),
        text: z.string().max(24_000).optional(),
        max_marks: z.number().int().min(0).max(200).optional(),
        marks: z.number().int().min(0).max(200).optional(),
        page_number: z.number().int().min(1).optional(),
        page: z.number().int().min(1).optional(),
      })
      .refine((question) => Boolean(question.question_text?.trim() || question.text?.trim()), {
        message: "Each question needs question_text or text.",
      })
      .transform((question) => ({
        id: question.id ?? question.question_id,
        number: question.question_number ?? question.number,
        text: question.question_text ?? question.text ?? "",
        marks: question.max_marks ?? question.marks,
        page: question.page_number ?? question.page,
      })),
  ]);

const requestSchema = z.object({
  subject: z.string().trim().min(1).max(160),
  questions: z.array(inputQuestionSchema).min(1).max(50),
  markScheme: z.string().trim().min(1).max(500_000),
});

type NormalizedQuestion = z.infer<typeof inputQuestionSchema>;

const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

async function matchesApiKey(supplied: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [suppliedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(supplied)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const suppliedBytes = new Uint8Array(suppliedHash);
  const expectedBytes = new Uint8Array(expectedHash);
  let mismatch = 0;
  for (let i = 0; i < expectedBytes.length; i++) mismatch |= suppliedBytes[i] ^ expectedBytes[i];
  return mismatch === 0;
}

function findSyllabus(subject: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalized = normalize(subject);
  return SYLLABI.find((syllabus) => {
    const data = syllabus.data as { subject_code?: string; subject_name?: string };
    return [syllabus.id, syllabus.label, data.subject_code, data.subject_name].some(
      (value) => value && normalize(value) === normalized,
    );
  });
}

function snapContentPoint(candidate: string | null | undefined, points: string[]): string | null {
  if (points.length === 0 || !candidate) return null;
  const words = new Set(candidate.toLowerCase().split(/\W+/).filter((word) => word.length > 3));
  let best = points[0];
  let bestScore = -1;
  for (const point of points) {
    const pointWords = point.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
    const score = pointWords.filter((word) => words.has(word)).length;
    if (score > bestScore) {
      bestScore = score;
      best = point;
    }
  }
  return best;
}

function questionLabel(question: NormalizedQuestion, index: number): string {
  return question.number?.trim() || String(index + 1);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);

  const expectedKey = Deno.env.get("ZSCRIBE_CLASSIFIER_API_KEY");
  const suppliedKey = request.headers.get("x-api-key") ?? "";
  if (!expectedKey || !suppliedKey || !(await matchesApiKey(suppliedKey, expectedKey))) {
    return reply({ error: "Unauthorized" }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Request body must be valid JSON." }, 400);
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return reply({ error: "Provide a subject, questions, and markScheme in the expected format." }, 400);
  }

  const syllabus = findSyllabus(parsed.data.subject);
  if (!syllabus) return reply({ error: `No syllabus found for subject "${parsed.data.subject}".` }, 400);

  const taxonomy = syllabus.data;
  const compact = compactTaxonomy(taxonomy);
  const subtopicList = taxonomyPromptBlock(compact);
  const validSubtopics = new Set(Object.keys(compact.subtopics));
  const classifiedQuestions: Array<Record<string, unknown>> = [];

  try {
    for (let index = 0; index < parsed.data.questions.length; index++) {
      const input = parsed.data.questions[index];
      const label = questionLabel(input, index);
      const prompt = [
        "[SUBTOPIC LIST]",
        subtopicList,
        "",
        `[QUESTION BLOCK ${label} — page ${input.page ?? 1}]`,
        input.text,
        "",
        "[MARKERS' REPORT / MARK SCHEME SLICE]",
        markSchemeSliceFor(parsed.data.markScheme, label),
      ].join("\n");
      const { content } = await geminiJson({
        prompt,
        systemPrompt: SYSTEM_PROMPT,
        signal: request.signal,
      });
      const items = extractQuestionItems(content) as Array<Record<string, unknown>>;
      if (items.length === 0) throw new Error(`Could not parse classification for question ${label}.`);

      for (const [itemIndex, item] of items.entries()) {
        const questionNumber = String(item.question_number ?? label);
        const requestedSubtopic =
          typeof item.subtopic_code === "string" && validSubtopics.has(item.subtopic_code)
            ? item.subtopic_code
            : null;
        const subtopicCode = requestedSubtopic ?? UNSORTED;
        const topicCode = requestedSubtopic ? (compact.parents[subtopicCode] ?? "") : UNSORTED;
        const points = requestedSubtopic ? contentPointsFor(taxonomy, subtopicCode) : [];
        const questionText =
          typeof item.question_text === "string" ? item.question_text : input.text;
        const modelMarks = Number(item.max_marks);
        classifiedQuestions.push({
          id: `${input.id ?? `question-${index + 1}`}:${questionNumber}:${itemIndex + 1}`,
          questionNumber,
          questionText,
          syllabusCode: subtopicCode,
          topicCode,
          topic: requestedSubtopic ? (compact.topics[topicCode] ?? "") : "Unsorted",
          subtopicCode,
          subtopic: requestedSubtopic
            ? (compact.subtopics[subtopicCode] ?? "")
            : "Unsorted (couldn't match a subtopic)",
          marks:
            Number.isInteger(modelMarks) && modelMarks >= 0 ? modelMarks : (input.marks ?? 0),
          assessmentObjective:
            typeof item.assessment_objective === "string" ? item.assessment_objective : "AO1",
          markSchemeAnswer:
            typeof item.mark_scheme_answer === "string" ? item.mark_scheme_answer : "",
          contentPoint: snapContentPoint(questionText, points),
        });
      }
    }
  } catch (error) {
    console.error(
      "[classify-paper-api] classification failed",
      error instanceof Error ? error.message : "unknown error",
    );
    if (error instanceof GeminiApiError) {
      return reply(
        {
          error: `Gemini API error${error.status ? ` (HTTP ${error.status})` : ""}: ${error.message}`,
          source: "gemini",
          targetUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        },
        error.status ?? 502,
      );
    }
    return reply({
      error: `Gemini classification failed: ${error instanceof Error ? error.message : "unknown error"}`,
      source: "gemini",
    }, 502);
  }

  return reply({ classifiedQuestions });
});
