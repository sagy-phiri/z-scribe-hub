import { describe, expect, it } from "vitest";
import { adaptHubQuestion, upsertHubQuestion } from "./hubQuestion";

const hubQuestion = {
  question_id: "hub-1",
  paper_year: 2024,
  paper_number: "12",
  question_number: "2(b)",
  question_text: "Explain diffusion.",
  max_marks: 2,
  mark_scheme_answer: "Particles move from higher to lower concentration.",
  topic_code: "B3",
  topic_title: "Cells",
  subtopic_code: "B3.1",
  subtopic_title: "Diffusion",
  content_point: "Explain particle movement.",
  has_diagram: true,
  assessment_objective: "AO1",
  diagram_bbox: { x: 1, y: 2, width: 3, height: 4 },
  page_number: 4,
  source_text: "A cell is placed in water.",
};

describe("Hub question adapter", () => {
  it("maps snake_case fields and retains Hub IDs, source text, and original diagram references", () => {
    expect(adaptHubQuestion(hubQuestion, "upload-1")).toMatchObject({
      id: "upload-1:hub-1",
      hubQuestionId: "hub-1",
      hubPaperYear: 2024,
      hubPaperNumber: "12",
      assessmentObjective: "AO1",
      diagramBBox: { x: 1, y: 2, width: 3, height: 4 },
      number: "2(b)",
      text: "Explain diffusion.",
      marks: 2,
      topic: "Cells",
      subtopic: "Diffusion",
      markScheme: "Particles move from higher to lower concentration.",
      sourceText: "A cell is placed in water.",
      hubHasDiagram: true,
      figure: false,
    });
  });

  it("retains unsorted questions in the visible review group", () => {
    const unsorted = adaptHubQuestion({
      ...hubQuestion,
      topic_code: "UNSORTED",
      subtopic_code: null,
      topic_title: "Unsorted",
      subtopic_title: null,
    }, "upload-1");
    expect(unsorted).toMatchObject({ topic: "Needs review", subtopic: "Needs review", classified: false });
  });

  it("deduplicates repeated delivery by Hub question_id", () => {
    const original = adaptHubQuestion(hubQuestion, "upload-1");
    const revised = adaptHubQuestion({ ...hubQuestion, question_text: "Updated question text." }, "upload-1");
    const result = upsertHubQuestion([original], revised);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: original.id, text: "Updated question text." });
  });

  it("keeps a deliberately reclassified subject separate from earlier results", () => {
    const biology = adaptHubQuestion(hubQuestion, "upload-1", "0180");
    const english = adaptHubQuestion(hubQuestion, "upload-1", "0175");
    const result = upsertHubQuestion([biology], english);
    expect(result).toHaveLength(2);
    expect(result.map(question => question.hubSubjectCode)).toEqual(["0180", "0175"]);
  });
});
