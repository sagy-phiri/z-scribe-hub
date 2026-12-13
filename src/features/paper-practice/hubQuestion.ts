import { z } from "zod";
import type { PaperQuestion } from "./model";

export const hubQuestionSchema = z.object({
  question_id: z.string().trim().min(1).max(200),
  paper_year: z.union([z.string(), z.number()]).nullish(),
  paper_number: z.union([z.string(), z.number()]).nullish(),
  question_number: z.union([z.string(), z.number()]).nullish(),
  question_text: z.string().trim().min(1).max(500_000),
  max_marks: z.number().int().min(0).max(1000).nullish(),
  mark_scheme_answer: z.string().max(500_000).nullish(),
  topic_code: z.string().max(200).nullish(),
  topic_title: z.string().max(500).nullish(),
  subtopic_code: z.string().max(200).nullish(),
  subtopic_title: z.string().max(500).nullish(),
  content_point: z.string().max(20_000).nullish(),
  assessment_objective: z.string().max(500).nullish(),
  has_diagram: z.boolean().nullish(),
  page_number: z.number().int().min(1).nullish(),
  diagram_bbox: z.unknown().nullish(),
  source_text: z.string().max(500_000).nullish(),
});

export type HubQuestion = z.infer<typeof hubQuestionSchema>;

const isUnsorted = (value: string | null | undefined) =>
  !value || value.trim().toLowerCase() === "unsorted";

export function adaptHubQuestion(question: unknown, uploadId: string, subjectCode?: string): PaperQuestion {
  const parsed = hubQuestionSchema.safeParse(question);
  if (!parsed.success) throw new Error("The Hub returned a question in an unsupported format.");
  const row = parsed.data;
  const number = row.question_number == null ? "?" : String(row.question_number);
  const needsReview = isUnsorted(row.topic_code) || isUnsorted(row.subtopic_code)
    || isUnsorted(row.topic_title) || isUnsorted(row.subtopic_title);

  return {
    id: subjectCode ? `${uploadId}:${subjectCode}:${row.question_id}` : `${uploadId}:${row.question_id}`,
    hubQuestionId: row.question_id,
    hubSubjectCode: subjectCode,
    hubPaperYear: row.paper_year ?? undefined,
    hubPaperNumber: row.paper_number ?? undefined,
    assessmentObjective: row.assessment_objective ?? undefined,
    diagramBBox: row.diagram_bbox ?? undefined,
    number,
    text: row.question_text,
    page: row.page_number ?? 1,
    marks: row.max_marks ?? 0,
    topic: needsReview ? "Needs review" : row.topic_title!.trim(),
    subtopic: needsReview ? "Needs review" : row.subtopic_title!.trim(),
    topicCode: row.topic_code ?? undefined,
    subtopicCode: row.subtopic_code ?? undefined,
    syllabusPointCode: row.subtopic_code ?? undefined,
    contentPoint: row.content_point ?? "",
    markScheme: row.mark_scheme_answer ?? "",
    modelAnswer: "",
    sourceText: row.source_text ?? undefined,
    hubHasDiagram: row.has_diagram ?? false,
    figure: false,
    classified: !needsReview,
  };
}

export function upsertHubQuestion(
  questions: PaperQuestion[],
  incoming: PaperQuestion,
): PaperQuestion[] {
  const index = questions.findIndex((question) =>
    question.hubQuestionId === incoming.hubQuestionId
    && question.hubSubjectCode === incoming.hubSubjectCode,
  );
  if (index < 0) return [...questions, incoming];
  return questions.map((question, currentIndex) =>
    currentIndex === index ? { ...incoming, id: question.id } : question,
  );
}
