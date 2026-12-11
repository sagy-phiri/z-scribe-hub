import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyQuestions } from "../../supabase/functions/classify-paper-api/lib/classifier.ts";
import { loadMapperSyllabus, loadSyllabus, mapperSubjectCode, supportsSubject } from "../../supabase/functions/classify-paper-api/lib/taxonomy-catalog.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("in-process PaperPractice classifier", () => {
  it("recognizes subjects without eagerly loading taxonomy data", async () => {
    expect(supportsSubject("Biology")).toBe(true);
    expect(supportsSubject("0183")).toBe(true);
    expect(supportsSubject("unknown")).toBe(false);

    const biology = await loadSyllabus("Biology");
    expect(biology?.subject_code).toBe("0180");
    expect(biology?.topics?.length).toBeGreaterThan(0);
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
    expect(taxonomy).toMatchObject({ subject_code: "0180", subject_name: "Biology" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://mapper-catalog.example/api/public/v1/syllabi",
      expect.objectContaining({ headers: { "x-api-key": "mapper-key" } }),
    );
  });

  it("keeps the submitted question ID and sends only the selected subject taxonomy", async () => {
    vi.stubGlobal("Deno", {
      env: { get: (name: string) => name === "OLLAMA_API_KEY_1" ? "ollama-test-key" : undefined },
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      const request = JSON.parse(String(init?.body)) as {
        messages: Array<{ content: string }>;
      };
      const prompt = request.messages[1].content;
      const firstTaxonomyEntry = prompt.match(/\n([^|\n]+)\|([^|\n]*)\|([^\n]+)/);
      if (!firstTaxonomyEntry) throw new Error("Classifier prompt did not contain a syllabus entry.");
      return new Response(JSON.stringify({
        message: {
          content: JSON.stringify({ questions: [{
            question_number: "1",
            question_text: "Define photosynthesis.",
            max_marks: 1,
            mark_scheme_answer: "The process by which plants make glucose.",
            topic_code: firstTaxonomyEntry[2],
            subtopic_code: firstTaxonomyEntry[1],
            assessment_objective: "AO1",
          }] }),
        },
      }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await classifyQuestions(
      "Biology",
      [{ id: "original-question-id", text: "Define photosynthesis.", marks: 1 }],
      "Question 1\n[1] Process by which plants make glucose.",
      undefined,
      { preserveInputIds: true },
    );

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: "original-question-id",
      topic: expect.any(String),
      subtopic: expect.any(String),
      subtopicCode: expect.any(String),
      contentPoint: expect.any(String),
      markSchemeAnswer: "The process by which plants make glucose.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const prompt = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).messages[1].content as string;
    expect(prompt).not.toContain("Plate tectonics");
  });

  it("classifies with the fetched mapper taxonomy through the shared AI provider", async () => {
    vi.stubGlobal("Deno", {
      env: { get: (name: string) => name === "OLLAMA_API_KEY_1" ? "ollama-test-key" : undefined },
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      if (String(input).endsWith("/api/public/v1/syllabi")) {
        return new Response(JSON.stringify({ subjects: [{
          subject_code: "0180",
          subject_name: "Biology",
          topics: [{ code: "B3", title: "Movement in and out of cells", subtopics: [
            { code: "B3.1", title: "Diffusion", content_points: ["Definition of diffusion"] },
          ] }],
        }] }));
      }
      const request = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      const prompt = request.messages[1].content;
      expect(prompt).toContain("B3.1|B3|Diffusion");
      expect(prompt).not.toContain("B1.1|");
      return new Response(JSON.stringify({
        message: { content: JSON.stringify({ questions: [{
          question_number: "1(a)",
          question_text: "Define diffusion.",
          max_marks: 2,
          mark_scheme_answer: "Movement from high to low concentration.",
          topic_code: "B3",
          subtopic_code: "B3.1",
          assessment_objective: "AO1",
        }] }) },
      }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const taxonomy = await loadMapperSyllabus("biology", "https://mapper-classify.example", "mapper-key");

    const results = await classifyQuestions(
      "Biology",
      [{ id: "original-part-id", number: "1(a)", text: "Define diffusion.", marks: 2 }],
      "Question 1(a)\nMovement from high to low concentration.",
      undefined,
      { preserveInputIds: true, taxonomy },
    );

    expect(results[0]).toMatchObject({ id: "original-part-id", subtopicCode: "B3.1" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses the configured Ollama route for classification", async () => {
    vi.stubGlobal("Deno", {
      env: { get: (name: string) => name === "OLLAMA_API_KEY_1" ? "ollama-test-key" : undefined },
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({
        message: {
          content: JSON.stringify({ questions: [{
            question_number: "1",
            question_text: "Define photosynthesis.",
            max_marks: 1,
            mark_scheme_answer: "Photosynthesis",
            topic_code: "B6",
            subtopic_code: "B6.1",
            assessment_objective: "AO1",
          }] }),
        },
      })),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await classifyQuestions(
      "Biology",
      [{ id: "original-question-id", text: "Define photosynthesis.", marks: 1 }],
      "Question 1\nPhotosynthesis [1]",
      undefined,
      { preserveInputIds: true },
    );

    expect(results[0]).toMatchObject({ id: "original-question-id", subtopicCode: "B6.1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:11434/api/chat");
  });

  it("rejects multiple generated parts when they cannot retain one unique input ID", async () => {
    vi.stubGlobal("Deno", {
      env: { get: (name: string) => name === "Gemini_1" ? "test-key" : undefined },
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({
        message: {
          content: JSON.stringify({ questions: [
            { question_number: "1(a)", subtopic_code: "B1", topic_code: "B", question_text: "Part a" },
            { question_number: "1(b)", subtopic_code: "B1", topic_code: "B", question_text: "Part b" },
          ] }),
        },
      })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(classifyQuestions(
      "Biology",
      [{ id: "original-question-id", text: "Question with parts." }],
      "Question 1\n[1] Mark scheme.",
      undefined,
      { preserveInputIds: true },
    )).rejects.toThrow("Expected one classification for question 1, received 2.");
  });
});
