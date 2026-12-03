import { extractQuestionItems } from "./json-salvage.ts";
import { markSchemeSliceFor } from "./question-chunks.ts";
import { compactTaxonomy, contentPointsFor, taxonomyPromptBlock } from "./taxonomy-compact.ts";
import { loadSyllabus, supportsSubject } from "./taxonomy-catalog.ts";
import { geminiJson } from "./lovable-ai.server.ts";
import { cloudflareWorkersAiJson } from "../../_shared/cloudflare-workers-ai.ts";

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

export type NormalizedQuestion = {
  id?: string;
  number?: string;
  text: string;
  marks?: number;
  page?: number;
};

type ClassifierOptions = {
  preserveInputIds?: boolean;
};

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

export async function classifyQuestions(
  subject: string,
  questions: NormalizedQuestion[],
  markScheme: string,
  signal?: AbortSignal,
  options: ClassifierOptions = {},
): Promise<Array<Record<string, unknown>>> {
  const taxonomy = await loadSyllabus(subject);
  if (!taxonomy || !supportsSubject(subject)) throw new Error(`No syllabus found for subject "${subject}".`);

  const compact = compactTaxonomy(taxonomy);
  const subtopicList = taxonomyPromptBlock(compact);
  const validSubtopics = new Set(Object.keys(compact.subtopics));
  const classifiedQuestions: Array<Record<string, unknown>> = [];

  for (let index = 0; index < questions.length; index++) {
    const input = questions[index];
    const label = questionLabel(input, index);
    const prompt = [
      "[SUBTOPIC LIST]",
      subtopicList,
      "",
      `[QUESTION BLOCK ${label} — page ${input.page ?? 1}]`,
      input.text,
      "",
      "[MARKERS' REPORT / MARK SCHEME SLICE]",
      markSchemeSliceFor(markScheme, label),
    ].join("\n");
    let content: string;
    try {
      const result = await cloudflareWorkersAiJson<{ questions: Array<Record<string, unknown>> }>(
        SYSTEM_PROMPT,
        prompt,
        { signal },
      );
      content = JSON.stringify(result.data);
    } catch (providerError) {
      if (signal?.aborted) throw new Error('Paper classification timed out or was cancelled.');
      console.warn("PaperPractice Cloudflare/Groq classification failed; trying Gemini", {
        name: providerError instanceof Error ? providerError.name : "unknown",
      });
      const result = await geminiJson({
        prompt,
        systemPrompt: SYSTEM_PROMPT,
        signal,
      });
      content = result.content;
    }
    const items = extractQuestionItems(content) as Array<Record<string, unknown>>;
    if (items.length === 0) throw new Error(`Could not parse classification for question ${label}.`);
    if (options.preserveInputIds && items.length !== 1) {
      throw new Error(`Expected one classification for question ${label}, received ${items.length}.`);
    }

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
        id: options.preserveInputIds
          ? input.id ?? `question-${index + 1}`
          : `${input.id ?? `question-${index + 1}`}:${questionNumber}:${itemIndex + 1}`,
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

  return classifiedQuestions;
}
