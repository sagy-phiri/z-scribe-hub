/// <reference lib="deno.ns" />

/**
 * Single AI backend for Z-Scribe: Ollama (local or tunnelled).
 *
 * Every AI feature in the app funnels through this module. Lovable AI and all
 * other cloud providers are intentionally disabled (out of credits) — flip
 * AI_PROVIDER back on only when credits exist.
 */

export type ChatMsg = { role: "system" | "user" | "assistant" | string; content: string };

export const DEFAULT_OLLAMA_BASE_URL = "https://swept-scenic-reassure.ngrok-free.dev";
export const DEFAULT_OLLAMA_MODEL = "gpt-oss:120b-cloud";

const TIMEOUT_MS = Number(Deno.env.get("OLLAMA_TIMEOUT_MS") || 120000);

export function ollamaBaseUrl(): string {
  return (Deno.env.get("OLLAMA_BASE_URL") || DEFAULT_OLLAMA_BASE_URL).replace(/\/+$/, "");
}

export function ollamaModel(): string {
  return Deno.env.get("OLLAMA_MODEL") || DEFAULT_OLLAMA_MODEL;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    // ngrok free tunnels otherwise return an HTML interstitial page.
    "ngrok-skip-browser-warning": "true",
  };
  const key = Deno.env.get("OLLAMA_API_KEY");
  if (key) h["Authorization"] = `Bearer ${key}`;
  return h;
}


function looksLikeHtml(body: string): boolean {
  const head = body.trimStart().slice(0, 200).toLowerCase();
  return head.startsWith("<!doctype") || head.startsWith("<html");
}

/** Turns tunnel/HTML error pages into an explanation an admin can act on. */
function describeBadBody(status: number, body: string): string {
  if (/ERR_NGROK_3200/i.test(body)) {
    return "the ngrok tunnel is offline — start `ollama serve` and re-open the tunnel";
  }
  if (looksLikeHtml(body)) {
    return `endpoint returned an HTML page (status ${status}) instead of JSON — check the base URL`;
  }
  return `ollama ${status}: ${body.slice(0, 300)}`;
}

export class OllamaUnavailableError extends Error {
  code = "AI_PROVIDER_UNAVAILABLE";
  constructor(message: string) {
    super(message);
  }
}

export interface OllamaChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
}

export interface OllamaChatResult {
  text: string;
  provider: "ollama";
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs: number;
}

/** OpenAI-compatible chat completion against Ollama. Throws OllamaUnavailableError on failure. */
export async function ollamaChat(
  messages: ChatMsg[],
  options: OllamaChatOptions = {},
): Promise<OllamaChatResult> {
  const model = options.model || ollamaModel();
  const url = `${ollamaBaseUrl()}/v1/chat/completions`;
  const started = Date.now();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: headers(),
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        temperature: typeof options.temperature === "number" ? options.temperature : 0.7,
        ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
        ...(options.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });

    const raw = await res.text();

    if (!res.ok) {
      throw new OllamaUnavailableError(describeBadBody(res.status, raw));
    }

    if (looksLikeHtml(raw)) {
      throw new OllamaUnavailableError(describeBadBody(res.status, raw));
    }

    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* handled below */ }
    const text = String(
      data?.choices?.[0]?.message?.content ?? data?.message?.content ?? data?.response ?? "",
    ).trim();

    if (!text) throw new OllamaUnavailableError("ollama returned an empty response");

    return {
      text,
      provider: "ollama",
      model,
      promptTokens: data?.usage?.prompt_tokens,
      completionTokens: data?.usage?.completion_tokens,
      latencyMs: Date.now() - started,
    };
  } catch (e) {
    if (e instanceof OllamaUnavailableError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    throw new OllamaUnavailableError(
      msg.includes("aborted") ? "ollama request timed out" : `ollama unreachable: ${msg.slice(0, 200)}`,
    );
  } finally {
    clearTimeout(timer);
  }
}

/** JSON-only helper. Returns null when the model produced unparsable output. */
export function parseJson<T = any>(text: string): T | null {
  const cleaned = String(text ?? "").replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch { /* fall through */ }
  for (const [open, close] of [["{", "}"], ["[", "]"]] as const) {
    const a = cleaned.indexOf(open);
    const b = cleaned.lastIndexOf(close);
    if (a >= 0 && b > a) {
      try { return JSON.parse(cleaned.slice(a, b + 1)) as T; } catch { /* continue */ }
    }
  }
  return null;
}

export async function ollamaJson<T = any>(
  systemPrompt: string,
  userPrompt: string,
  options: OllamaChatOptions = {},
): Promise<T> {
  const out = await ollamaChat(
    [
      {
        role: "system",
        content: `${systemPrompt}

IMPORTANT: Reply with VALID JSON ONLY. No markdown fences. No commentary.`,
      },
      { role: "user", content: userPrompt },
    ],
    { ...options, json: true },
  );
  const parsed = parseJson<T>(out.text);
  if (parsed === null) throw new Error("Invalid JSON response from AI");
  return parsed;
}

/** Lightweight reachability + model probe used by the admin AI settings page. */
export async function ollamaHealth() {
  const base = ollamaBaseUrl();
  const model = ollamaModel();
  try {
    const res = await fetch(`${base}/v1/models`, { headers: headers() });
    if (!res.ok) {
      return { provider: "ollama", ok: false, model, baseUrl: base, message: `Endpoint returned ${res.status}.` };
    }
    const raw = await res.text();
    if (looksLikeHtml(raw)) {
      return { provider: "ollama", ok: false, model, baseUrl: base, message: `Could not reach Ollama: ${describeBadBody(res.status, raw)}.` };
    }
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* tolerate */ }
    const models: string[] = Array.isArray(data?.data)
      ? data.data.map((m: any) => String(m?.id ?? "")).filter(Boolean)
      : [];
    const modelAvailable = models.length === 0 ? true : models.includes(model);
    return {
      provider: "ollama",
      ok: true,
      model,
      models,
      modelAvailable,
      baseUrl: base,
      apiKeySet: !!Deno.env.get("OLLAMA_API_KEY"),
      message: modelAvailable ? `Connected. Model ${model} is available.` : `Connected, but ${model} is not pulled.`,
    };
  } catch (e) {
    return {
      provider: "ollama",
      ok: false,
      model,
      baseUrl: base,
      message: `Could not reach Ollama: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`,
    };
  }
}
