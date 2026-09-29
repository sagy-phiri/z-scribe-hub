/// <reference lib="deno.ns" />

/**
 * Single AI backend for Z-Scribe: Ollama Cloud (https://ollama.com) by default.
 * Runs 24/7 without a local PC or tunnel. OLLAMA_BASE_URL may override it,
 * but legacy ngrok tunnel URLs are ignored in favour of the cloud.
 */

export type ChatMsg = { role: "system" | "user" | "assistant" | string; content: string };

export const DEFAULT_OLLAMA_BASE_URL = "https://ollama.com";
export const DEFAULT_OLLAMA_MODEL = "gpt-oss:120b";

const TIMEOUT_MS = Number(Deno.env.get("OLLAMA_TIMEOUT_MS") || 120000);

export function ollamaBaseUrl(): string {
  const env = (Deno.env.get("OLLAMA_BASE_URL") || "").trim();
  const base = env && !/ngrok/i.test(env) ? env : DEFAULT_OLLAMA_BASE_URL;
  return base.replace(/\/+$/, "").replace(/\/(api|v1)$/, "");
}

export function isCloud(): boolean {
  return /(^|\.)ollama\.com$/i.test(new URL(ollamaBaseUrl()).hostname);
}

export function ollamaModel(): string {
  const m = Deno.env.get("OLLAMA_MODEL") || DEFAULT_OLLAMA_MODEL;
  // On ollama.com the "-cloud" suffix (used by local proxies) is not part of the name.
  return isCloud() ? m.replace(/[-:]cloud$/i, "") : m;
}

function headers(apiKeyEnv = "OLLAMA_API_KEY"): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (!isCloud()) h["ngrok-skip-browser-warning"] = "true";
  const key = Deno.env.get(apiKeyEnv);
  if (apiKeyEnv !== "OLLAMA_API_KEY" && !key) throw new OllamaUnavailableError(`${apiKeyEnv} is not configured`);
  if (key) h["Authorization"] = `Bearer ${key}`;
  return h;
}

function looksLikeHtml(body: string): boolean {
  const head = body.trimStart().slice(0, 200).toLowerCase();
  return head.startsWith("<!doctype") || head.startsWith("<html");
}

function describeBadBody(status: number, body: string): string {
  if (status === 401 || status === 403) return `ollama ${status}: API key missing or invalid (OLLAMA_API_KEY)`;
  if (!isCloud() && /ERR_NGROK_3200/i.test(body)) {
    return "the ngrok tunnel is offline — start `ollama serve` and re-open the tunnel";
  }
  if (looksLikeHtml(body)) return `endpoint returned an HTML page (status ${status}) instead of JSON — check the base URL`;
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
  /** Secret name holding the Ollama key for this feature (default OLLAMA_API_KEY). */
  apiKeyEnv?: string;
}

export interface OllamaChatResult {
  text: string;
  provider: "ollama";
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs: number;
}

/** Cloud uses native /api/chat; custom hosts use OpenAI-compatible /v1/chat/completions. */
export function chatEndpoint(): string {
  return `${ollamaBaseUrl()}${isCloud() ? "/api/chat" : "/v1/chat/completions"}`;
}

export async function ollamaChat(
  messages: ChatMsg[],
  options: OllamaChatOptions = {},
): Promise<OllamaChatResult> {
  const model = (options.model || ollamaModel()).replace(isCloud() ? /[-:]cloud$/i : /$^/, "");
  const url = chatEndpoint();
  const native = url.endsWith("/api/chat");
  const started = Date.now();
  const temperature = typeof options.temperature === "number" ? options.temperature : 0.7;

  const body = native
    ? {
      model,
      messages,
      stream: false,
      ...(options.json ? { format: "json" } : {}),
      options: { temperature, ...(options.maxTokens ? { num_predict: options.maxTokens } : {}) },
    }
    : {
      model,
      messages,
      stream: false,
      temperature,
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
    };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);

  try {
    const res = await fetch(url, { method: "POST", headers: headers(options.apiKeyEnv), signal: controller.signal, body: JSON.stringify(body) });
    const raw = await res.text();
    if (!res.ok || looksLikeHtml(raw)) throw new OllamaUnavailableError(describeBadBody(res.status, raw));

    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* handled below */ }
    const text = String(
      data?.message?.content ?? data?.choices?.[0]?.message?.content ?? data?.response ?? "",
    ).trim();
    if (!text) throw new OllamaUnavailableError("ollama returned an empty response");

    return {
      text,
      provider: "ollama",
      model,
      promptTokens: data?.usage?.prompt_tokens ?? data?.prompt_eval_count,
      completionTokens: data?.usage?.completion_tokens ?? data?.eval_count,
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
      { role: "system", content: `${systemPrompt}\n\nIMPORTANT: Reply with VALID JSON ONLY. No markdown fences. No commentary.` },
      { role: "user", content: userPrompt },
    ],
    { ...options, json: true },
  );
  const parsed = parseJson<T>(out.text);
  if (parsed === null) throw new Error("Invalid JSON response from AI");
  return parsed;
}

/** Reachability + model probe. Cloud: /api/tags with Bearer token. */
export async function ollamaHealth() {
  const base = ollamaBaseUrl();
  const model = ollamaModel();
  const cloud = isCloud();
  const apiKeySet = !!Deno.env.get("OLLAMA_API_KEY");
  if (cloud && !apiKeySet) {
    return { provider: "ollama", ok: false, model, baseUrl: base, apiKeySet, message: "OLLAMA_API_KEY is not set for Ollama Cloud." };
  }
  try {
    const res = await fetch(`${base}${cloud ? "/api/tags" : "/v1/models"}`, { headers: headers() });
    const raw = await res.text();
    if (!res.ok || looksLikeHtml(raw)) {
      return { provider: "ollama", ok: false, model, baseUrl: base, apiKeySet, message: `Could not reach Ollama: ${describeBadBody(res.status, raw)}.` };
    }
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* tolerate */ }
    const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.data) ? data.data : [];
    const models: string[] = list.map((m: any) => String(m?.name ?? m?.model ?? m?.id ?? "")).filter(Boolean);
    const modelAvailable = models.length === 0 || models.includes(model) || models.some((m) => m.startsWith(model));
    return {
      provider: "ollama",
      ok: true,
      model,
      models,
      modelAvailable,
      baseUrl: base,
      apiKeySet,
      message: cloud
        ? `Connected to Ollama Cloud. Model ${model}${modelAvailable ? " is available" : " not listed"}.`
        : modelAvailable ? `Connected. Model ${model} is available.` : `Connected, but ${model} is not pulled.`,
    };
  } catch (e) {
    return {
      provider: "ollama",
      ok: false,
      model,
      baseUrl: base,
      apiKeySet,
      message: `Could not reach Ollama: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`,
    };
  }
}
