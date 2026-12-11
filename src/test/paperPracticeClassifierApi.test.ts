import { afterEach, describe, expect, it, vi } from "vitest";
import { ClassificationApiError, requestPaperClassification } from "../../supabase/functions/paper-practice-ai/classifier-api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const question = {
  id: "part-1",
  number: "1(a)(i)",
  page: 2,
  text: "Define diffusion.",
  marks: 2,
  markScheme: "Net movement from high to low concentration.",
};

describe("PaperPractice classification API client", () => {
  it("sends labelled questions and mark-scheme slices to the authenticated classifier", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      classifiedQuestions: [{ id: "part-1", subtopicCode: "B3.1" }],
    })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestPaperClassification({
      baseUrl: "https://backend.example/",
      apiKey: "server-secret",
      subject: "biology",
      questions: [question],
      requestId: "request-123",
    });

    expect(result).toEqual({ classifiedQuestions: [{ id: "part-1", subtopicCode: "B3.1" }] });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://backend.example/functions/v1/classify-paper-api",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": "server-secret",
          "x-request-id": "request-123",
        },
      }),
    );
    const request = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(request).toEqual({
      subject: "biology",
      questions: [{
        id: "part-1",
        question_number: "1(a)(i)",
        page_number: 2,
        text: "Define diffusion.",
        marks: 2,
      }],
      markScheme: "Question 1(a)(i)\nNet movement from high to low concentration.",
      preserveInputIds: true,
    });
  });

  it("returns a saved-paper message for a resource-limit response", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{"code":"WORKER_RESOURCE_LIMIT","message":"internal detail"}', { status: 546 }),
    ));

    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "biology",
      questions: [question],
    })).rejects.toMatchObject({
      name: "ClassificationApiError",
      message: "The paper-sorting API temporarily ran out of resources. Your paper is saved; retry sorting shortly.",
    } satisfies Partial<ClassificationApiError>);
    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "biology",
      questions: [question],
    })).rejects.not.toThrow("internal detail");
  });

  it("surfaces mapper syllabus failures separately from AI-provider failures", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{"error":"No syllabus found for subject \\"0180\\".","source":"syllabus-mapper"}', { status: 400 }),
    ));
    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "biology",
      questions: [question],
    })).rejects.toThrow("The syllabus mapper does not have a matching syllabus");
  });

  it("does not call the API without server credentials", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "",
      subject: "biology",
      questions: [question],
    })).rejects.toThrow("The paper-sorting API is not configured on the server.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a matching mark scheme before classification", async () => {
    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "biology",
      questions: [{ ...question, markScheme: "" }],
    })).rejects.toThrow("A matched mark scheme is required");
  });
});
