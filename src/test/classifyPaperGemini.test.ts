import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiJson, GEMINI_MODEL, GeminiApiError } from "../../supabase/functions/classify-paper-api/lib/lovable-ai.server.ts";

const endpoint = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Gemini classifier provider", () => {
  it("uses the direct Gemini OpenAI-compatible endpoint and configured model", async () => {
    vi.stubGlobal("Deno", { env: { get: (name: string) => name === "GEMINI_API_KEY" ? "test-key" : undefined } });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await geminiJson({ systemPrompt: "Classify.", prompt: "Question." });

    expect(result.content).toBe('{"questions":[]}');
    expect(result.model).toBe(GEMINI_MODEL);
    expect(fetchMock).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "POST",
      headers: { "content-type": "application/json", Authorization: "Bearer test-key" },
    }));
    const request = fetchMock.mock.calls[0][1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      model: "gemini-3.8-flash",
      response_format: { type: "json_object" },
    });
  });

  it("reports a missing Gemini key instead of calling another provider", async () => {
    vi.stubGlobal("Deno", { env: { get: () => undefined } });
    vi.stubGlobal("process", { env: {} });
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(geminiJson({ prompt: "Question." })).rejects.toMatchObject(
      {
        name: "GeminiApiError",
        status: 500,
        message: "No Gemini API key is configured (Germini_1, Gemini_1, Gemini_2, Gemini_3, or GEMINI_API_KEY).",
      } satisfies Partial<GeminiApiError>,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("prefers an existing Gemini_1 secret over the legacy placeholder key", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => {
          if (name === "Gemini_1") return "real-gemini-key";
          if (name === "GEMINI_API_KEY") return "<YOUR_EXISTING_GEMINI_KEY>";
          return undefined;
        },
      },
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await geminiJson({ prompt: "Question." });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      "content-type": "application/json",
      Authorization: "Bearer real-gemini-key",
    });
  });

  it("uses the existing Gemini_API_Key secret variants", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => name === "Gemini_API_Key_2" ? "second-valid-key" : undefined,
      },
    });
    vi.stubGlobal("process", { env: {} });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await geminiJson({ prompt: "Question." });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      "content-type": "application/json",
      Authorization: "Bearer second-valid-key",
    });
  });

  it("preserves Gemini HTTP status and raw error response", async () => {
    vi.stubGlobal("Deno", { env: { get: (name: string) => name === "GEMINI_API_KEY" ? "test-key" : undefined } });
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response('{"error":"quota exceeded"}', { status: 429 }),
    ));

    await expect(geminiJson({ prompt: "Question." })).rejects.toMatchObject({
      name: "GeminiApiError",
      status: 429,
      message: '{"error":"quota exceeded"}',
    });
  });

  it("rotates from a Gemini 400 invalid-key response to Gemini_2", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => {
          if (name === "Gemini_1") return "expired-key";
          if (name === "Gemini_2") return "valid-key";
          return undefined;
        },
      },
    });
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{"error":{"message":"Please pass a valid API key"}}', { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await geminiJson({ prompt: "Question." });

    expect(result.content).toBe('{"questions":[]}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({
      "content-type": "application/json",
      Authorization: "Bearer valid-key",
    });
  });

  it("uses the existing misspelled Germini_N secret names", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => {
          if (name === "Germini_1") return "expired-key";
          if (name === "Germini_2") return "valid-key";
          return undefined;
        },
      },
    });
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{"error":{"message":"Please pass a valid API key"}}', { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await geminiJson({ prompt: "Question." });

    expect(result.content).toBe('{"questions":[]}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({
      "content-type": "application/json",
      Authorization: "Bearer valid-key",
    });
  });

  it("caps provider rotation at eight failed attempts", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => ({
          Gemini_API_Key: "first-key",
          Gemini_API_Key_2: "second-key",
        }[name]),
      },
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response('{"error":"temporarily unavailable"}', { status: 503 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(geminiJson({ prompt: "Question." })).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(8);
  });

  it("falls back to the next Gemini model when the API retires a model", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => name === "Gemini_1" ? "valid-key" : undefined,
      },
    });
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(
        '{"error":{"message":"This model models/gemini-3.8-flash is no longer available. Please update your code to use models/gemini-3.6-flash."}}',
        { status: 400 },
      ))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await geminiJson({ prompt: "Question." });

    expect(result.model).toBe("gemini-3.6-flash");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).model).toBe("gemini-3.8-flash");
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).model).toBe("gemini-3.6-flash");
  });
});
