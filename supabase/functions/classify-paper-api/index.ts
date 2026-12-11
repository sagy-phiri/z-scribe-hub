import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

import { classifyQuestions } from "./lib/classifier.ts";
import { loadMapperSyllabus, SyllabusMapperApiError, supportsSubject } from "./lib/taxonomy-catalog.ts";
import { OllamaUnavailableError } from "../_shared/ollama.ts";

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
  preserveInputIds: z.boolean().optional().default(false),
});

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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);
  const requestId = request.headers.get('x-request-id')?.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 80) || crypto.randomUUID();
  const started = Date.now();
  console.info('[classify-paper-api] request received', { requestId });

  const expectedKey = Deno.env.get("ZSCRIBE_CLASSIFIER_API_KEY") ?? "";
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
  if (!supportsSubject(parsed.data.subject)) {
    return reply({ error: `No syllabus found for subject "${parsed.data.subject}".` }, 400);
  }

  try {
    console.info('[classify-paper-api] classification started', { requestId, subject: parsed.data.subject, count: parsed.data.questions.length });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(135_000)]);
    const taxonomy = await loadMapperSyllabus(
      parsed.data.subject,
      Deno.env.get("SYLLABUS_MAPPER_BASE_URL") ?? "",
      Deno.env.get("SYLLABUS_MAPPER_API_KEY") ?? "",
      signal,
    );
    const classifiedQuestions = await classifyQuestions(
      parsed.data.subject,
      parsed.data.questions,
      parsed.data.markScheme,
      signal,
      { preserveInputIds: parsed.data.preserveInputIds, taxonomy },
    );
    console.info('[classify-paper-api] classification complete', { requestId, count: classifiedQuestions.length, elapsedMs: Date.now() - started });
    return reply({ classifiedQuestions, requestId });
  } catch (error) {
    console.error(
      "[classify-paper-api] classification failed",
      { requestId, elapsedMs: Date.now() - started, name: error instanceof Error ? error.name : 'unknown' },
    );
    if (error instanceof Error && /timed out|cancelled|abort/i.test(error.message)) {
      return reply({ error: 'The syllabus API timed out. Completed parts are saved; retry sorting.', requestId }, 504);
    }
    if (error instanceof SyllabusMapperApiError) {
      return reply({ error: error.message, source: "syllabus-mapper", requestId }, error.status);
    }
    if (error instanceof OllamaUnavailableError) {
      return reply({ error: error.message, source: "ollama", requestId }, 503);
    }
    return reply({
      error: `Ollama classification failed: ${error instanceof Error ? error.message : "unknown error"}`,
      source: "ollama",
    }, 503);
  }

});
