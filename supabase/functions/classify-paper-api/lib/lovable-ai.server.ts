const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
export const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
] as const;
export const GEMINI_MODEL = GEMINI_MODELS[0];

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
  const keyNames = [
    "Germini_1",
    "Germini_2",
    "Germini_3",
    "Gemini_1",
    "Gemini_2",
    "Gemini_3",
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
  ];
  const keys = keyNames
    .map((name) => getEnv(name)?.trim())
    .filter((value): value is string => Boolean(value));
  const uniqueKeys = [...new Set(keys)];
  if (uniqueKeys.length === 0) {
    throw new GeminiApiError(
      "No Gemini API key is configured (Germini_1, Gemini_1, Gemini_2, Gemini_3, or GEMINI_API_KEY).",
      500,
    );
  }

  const system = `${opts.systemPrompt ?? ""}\n\nReply with valid JSON only.`.trim();
  const started = Date.now();
  let lastError: GeminiApiError | undefined;
  for (const model of GEMINI_MODELS) {
    for (const key of uniqueKeys) {
      const response = await fetch(GEMINI_ENDPOINT, {
        method: "POST",
        signal: opts.signal,
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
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
        lastError = new GeminiApiError(responseText, response.status);
        const modelUnavailable =
          response.status === 404 ||
          (response.status === 400 &&
            /model.{0,100}(no longer available|not available|not found|unsupported)|update your code to use models\//i.test(
              responseText,
            ));
        if (modelUnavailable) break;
        if ([400, 401, 403, 429, 500, 502, 503, 504].includes(response.status)) continue;
        throw lastError;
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
        model,
        promptChars: system.length + opts.prompt.length,
      };
    }
  }

  throw lastError ?? new GeminiApiError("Gemini request failed.", 502);
}
