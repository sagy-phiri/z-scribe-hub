import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ClassificationApiError,
  requestPaperClassification,
} from "../../supabase/functions/paper-practice-ai/classifier-api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("PaperPractice classification API client", () => {
  it("sends one bounded batch to the authenticated classifier API", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      classifiedQuestions: [{ id: "part-1", subtopicCode: "B1.1" }],
    })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestPaperClassification({
      baseUrl: "https://backend.example/",
      apiKey: "server-secret",
      subject: "Biology",
      questions: [{ id: "part-1", text: "State one function.", marks: 1, markScheme: "One valid function [1]" }],
    });

    expect(result).toEqual({ classifiedQuestions: [{ id: "part-1", subtopicCode: "B1.1" }] });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://backend.example/functions/v1/classify-paper-api",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": "server-secret" },
      }),
    );
    const request = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(request).toEqual({
      subject: "Biology",
      questions: [{ id: "part-1", text: "State one function.", marks: 1 }],
      markScheme: "Question 1\nOne valid function [1]",
      preserveInputIds: true,
    });
  });

  it("returns a saved-paper message for a resource-limit response", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{"code":"WORKER_RESOURCE_LIMIT","message":"internal detail"}', { status: 546 }),
    ));

    const request = requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "Biology",
      questions: [{ id: "part-1", text: "Question", marks: 1, markScheme: "Answer [1]" }],
    });

    await expect(request).rejects.toMatchObject({
      name: "ClassificationApiError",
      message: "The paper-sorting API temporarily ran out of resources. Your paper is saved; retry sorting shortly.",
    } satisfies Partial<ClassificationApiError>);
    await expect(request).rejects.not.toThrow("internal detail");
  });

  it("distinguishes Gemini authentication failures from internal API credentials", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{"error":"Provider rejected the key","source":"gemini"}', { status: 403 }),
    ));

    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "server-secret",
      subject: "Biology",
      questions: [{ id: "part-1", text: "Question", marks: 1, markScheme: "Answer [1]" }],
    })).rejects.toThrow("Gemini rejected the configured API keys or model access.");
  });

  it("does not call the API without server credentials", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestPaperClassification({
      baseUrl: "https://backend.example",
      apiKey: "",
      subject: "Biology",
      questions: [{ id: "part-1", text: "Question", marks: 1, markScheme: "Answer [1]" }],
    })).rejects.toThrow("The paper-sorting API is not configured on the server.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
