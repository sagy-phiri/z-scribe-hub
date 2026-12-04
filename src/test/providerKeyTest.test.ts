import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { testConfiguredTextProviderKeys } from "../../supabase/functions/_shared/ai-providers";

describe("text provider key diagnostics", () => {
  let env: Record<string, string>;

  beforeEach(() => {
    env = {};
    vi.stubGlobal("Deno", { env: { get: (name: string) => env[name] } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tests each configured text-key alias independently with bounded output", async () => {
    env.GROG1 = "groq-key-one";
    env.GROQ_API_KEY_2 = "groq-key-two";
    env.Gemini_1 = "gemini-key-one";
    env.Gemini_API_KEY_2 = "gemini-key-two";
    env.Zscribe_paper_practice_ID = "account-id";
    env.Zscribe_paper_practice_API = "cloudflare-token";

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com")) {
        expect(JSON.parse(String(init?.body)).generationConfig.maxOutputTokens).toBe(32);
        return new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: "gemini says hi" }] } }],
        }), { status: 200 });
      }
      if (url.includes("api.cloudflare.com")) {
        expect(JSON.parse(String(init?.body)).max_tokens).toBe(512);
        return new Response(JSON.stringify({ result: { response: "cloudflare says hi" } }), { status: 200 });
      }
      expect(JSON.parse(String(init?.body)).max_tokens).toBe(512);
      return new Response(JSON.stringify({
        choices: [{ message: { content: "groq says hi" } }],
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await testConfiguredTextProviderKeys("hi");

    expect(results).toHaveLength(4);
    expect(results.map(({ secretName }) => secretName)).toEqual([
      "GROG1",
      "GROQ_API_KEY_2",
      "Gemini_API_KEY_2",
      "Gemini_1",
    ]);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("api.cloudflare.com"))).toBe(false);
    expect(results.every(({ status, httpStatus }) => status === "success" && httpStatus === 200)).toBe(true);
    expect(results.map(({ output }) => output)).toEqual([
      "groq says hi",
      "groq says hi",
      "gemini says hi",
      "gemini says hi",
    ]);
  });

  it("redacts configured secrets from provider output and errors", async () => {
    env.GROQ_API_KEY = "secret-groq-key";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify({
      choices: [{ message: { content: "accidental secret-groq-key echo" } }],
    }), { status: 200 })));

    const results = await testConfiguredTextProviderKeys("hi");

    expect(results[0]).toMatchObject({
      status: "success",
      output: "accidental [redacted] echo",
    });
  });

  it("reports HTTP failures without returning the rejected key", async () => {
    env.GROQ_API_KEY = "secret-groq-key";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async () => new Response(
      JSON.stringify({ error: "invalid key secret-groq-key" }),
      { status: 401 },
    )));

    const results = await testConfiguredTextProviderKeys("hi");

    expect(results[0]).toMatchObject({
      status: "error",
      httpStatus: 401,
      error: expect.stringContaining("[redacted]"),
    });
    expect(results[0].error).not.toContain("secret-groq-key");
  });

  it("limits Replicate text diagnostics to a short output", async () => {
    env.REPLICATE_API_TOKEN = "replicate-token";
    env.REPLICATE_TEXT_MODEL = "owner/model";
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      expect(JSON.parse(String(init?.body)).input.max_new_tokens).toBe(32);
      return new Response(JSON.stringify({ output: "replicate says hi" }), { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(testConfiguredTextProviderKeys("hi")).resolves.toMatchObject([{
      provider: "replicate_text",
      status: "success",
      httpStatus: 201,
      output: "replicate says hi",
    }]);
  });

  it("reports when no supported text provider keys are configured", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(testConfiguredTextProviderKeys("hi")).resolves.toEqual([{
      provider: "none",
      secretName: "AI provider secrets",
      status: "missing",
      latencyMs: 0,
      error: "No supported text-provider API keys are configured.",
    }]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
