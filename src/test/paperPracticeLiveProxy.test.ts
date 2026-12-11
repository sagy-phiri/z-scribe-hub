import { afterEach, describe, expect, it, vi } from "vitest";
import { requestLiveCatalogue } from "../../supabase/functions/paper-practice-ai/live-catalog-api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PaperPractice live catalogue server proxy", () => {
  it("uses the configured service URL and API key without exposing credentials to the browser", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify([{ paperId: "paper-1", questionNumber: "1" }]), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestLiveCatalogue({
      baseUrl: "https://mapper.example/",
      apiKey: "server-only-key",
      endpoint: "questions",
    })).resolves.toEqual([{ paperId: "paper-1", questionNumber: "1" }]);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://mapper.example/api/public/v1/questions",
      expect.objectContaining({
        method: "GET",
        headers: { "x-api-key": "server-only-key" },
      }),
    );
  });

  it("forwards a live answer only to the public catalogue marking route", async () => {
    const result = {
      marksAwarded: 1,
      totalMarks: 2,
      verdict: "Partially correct.",
      pointsMatched: ["Correct point"],
      pointsMissed: ["Missing point"],
      suggestedImprovement: "Add the missing point.",
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(result), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestLiveCatalogue({
      baseUrl: "https://mapper.example",
      apiKey: "server-only-key",
      endpoint: "mark",
      body: { paperId: "paper-1", questionNumber: "2(a)", studentAnswer: "My answer" },
    })).resolves.toEqual(result);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://mapper.example/api/public/v1/mark",
      expect.objectContaining({
        method: "POST",
        headers: { "x-api-key": "server-only-key", "Content-Type": "application/json" },
        body: JSON.stringify({ paperId: "paper-1", questionNumber: "2(a)", studentAnswer: "My answer" }),
      }),
    );
  });

  it("reports rejected classifier credentials without exposing their value", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    ));

    await expect(requestLiveCatalogue({
      baseUrl: "https://mapper.example",
      apiKey: "server-only-key",
      endpoint: "questions",
    })).rejects.toMatchObject({
      name: "LiveCatalogueApiError",
      message: "The live question service rejected its server API key. Check ZSCRIBE_CLASSIFIER_API_KEY.",
      status: 401,
    });
  });
});
