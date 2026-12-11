import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyWithMapper } from "../../supabase/functions/classify-paper-api/lib/mapper-classifier.ts";
import { loadMapperSyllabus, mapperSubjectCode, supportsSubject } from "../../supabase/functions/classify-paper-api/lib/taxonomy-catalog.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PaperPractice mapper classifier", () => {
  it("recognizes subjects without eagerly loading taxonomy data", async () => {
    expect(supportsSubject("Biology")).toBe(true);
    expect(supportsSubject("0183")).toBe(true);
    expect(supportsSubject("unknown")).toBe(false);

  });

  it("loads the current mapper syllabus and maps Biology to the approved 0180 fallback", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      subjects: [
        { subject_code: "0181", subject_name: "Physical Science", topics: [{ code: "P1" }] },
        { subject_code: "0180", subject_name: "Biology", topics: [{ code: "B3", subtopics: [{ code: "B3.1" }] }] },
      ],
    })));
    vi.stubGlobal("fetch", fetchMock);

    const taxonomy = await loadMapperSyllabus("biology", "https://mapper-catalog.example", "mapper-key");

    expect(mapperSubjectCode("biology")).toBe("0180");
    expect(mapperSubjectCode("Biology")).toBe("0180");
    expect(taxonomy).toMatchObject({ subject_code: "0180", subject_name: "Biology" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://mapper-catalog.example/api/public/v1/syllabi",
      expect.objectContaining({ headers: { "x-api-key": "mapper-key" } }),
    );
  });

  it("sends full question and mark-scheme text to the authenticated mapper and normalizes its stream", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response([
      JSON.stringify({
        type: "question",
        question: {
          question_number: "1(a)",
          topic_code: "B3",
          topic_title: "Cells",
          subtopic_code: "B3.1",
          subtopic_title: "Diffusion",
          content_point: "Definition of diffusion",
          mark_scheme_answer: "Movement from high to low concentration.",
        },
      }),
      JSON.stringify({ type: "done", total: 1 }),
    ].join("\n")));
    vi.stubGlobal("fetch", fetchMock);

    const text = "Question text ".repeat(100);
    const markScheme = "Marking point ".repeat(100);
    const results = await classifyWithMapper(
      "biology",
      { subject_code: "0180", topics: [] },
      [{ id: "original-part-id", number: "1(a)", text, page: 2, marks: 2 }],
      markScheme,
      "https://mapper.example",
      "mapper-key",
    );

    expect(results).toEqual([{
      id: "original-part-id",
      topic: "Cells",
      subtopic: "Diffusion",
      subtopicCode: "B3.1",
      contentPoint: "Definition of diffusion",
      markSchemeAnswer: "Movement from high to low concentration.",
    }]);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://mapper.example/api/public/v1/classify-stream",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": "mapper-key" },
      }),
    );
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload).toMatchObject({
      subject: "0180",
      taxonomy: { subject_code: "0180" },
      questions: [{ questionNumber: "1(a)", questionText: text, page: 2 }],
      markSchemeText: markScheme,
    });
  });

  it("surfaces mapper classification errors instead of falling back to another provider", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response([
      JSON.stringify({ type: "error", friendly: "The mapper could not classify this question." }),
    ].join("\n"))));

    await expect(classifyWithMapper(
      "biology",
      { subject_code: "0180" },
      [{ id: "part-1", text: "Question text." }],
      "Question 1\nMarking point.",
      "https://mapper.example",
      "mapper-key",
    )).rejects.toThrow("The mapper could not classify this question.");
  });
});
