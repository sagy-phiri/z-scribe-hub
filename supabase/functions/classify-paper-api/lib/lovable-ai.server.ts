const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
export const GEMINI_MODEL = "gemini-2.5-flash";

type RuntimeEnv = typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
  Deno?: { env?: { get?: (name: string) => string | undefined } };
};

function getEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeEnv;
  return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

export async function geminiJson(opts: {
  systemPrompt?: string;
  prompt: string;
  signal?: AbortSignal;
}): Promise<{ content: string; latencyMs: number; model: string; promptChars: number }> {
  const key = getEnv("GEMINI_API_KEY")?.trim();
  if (!key) throw new GeminiApiError("GEMINI_API_KEY is not configured.", 500);

  const system = `${opts.systemPrompt ?? ""}\n\nReply with valid JSON only.`.trim();
  const started = Date.now();
  const response = await fetch(GEMINI_ENDPOINT, {
    method: "POST",
    signal: opts.signal,
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: GEMINI_MODEL,
      temperature: 0.1,
      max_tokens: 4096,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: opts.prompt },
      ],
    }),
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new GeminiApiError(responseText, response.status);
  }

  let result: { choices?: Array<{ message?: { content?: unknown } }> };
  try {
    result = JSON.parse(responseText);
  } catch {
    throw new GeminiApiError("Gemini returned an invalid JSON response.");
  }
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new GeminiApiError("Gemini response did not contain text content.");
  }

  return {
    content,
    latencyMs: Date.now() - started,
    model: GEMINI_MODEL,
    promptChars: system.length + opts.prompt.length,
  };
}
