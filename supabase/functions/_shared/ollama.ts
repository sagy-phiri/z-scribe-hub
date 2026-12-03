/// <reference lib="deno.ns" />

import { parseJson } from "./json.ts";
export { parseJson } from "./json.ts";

export type ChatMsg = { role: "system" | "user" | "assistant" | string; content: string; images?: string[] };

export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "llama3.2:latest";
export const DEFAULT_OLLAMA_NUM_CTX = 2048;
export const OLLAMA_TIMEOUT_MS = 120_000;

type RuntimeEnv = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};

function getEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeEnv;
  return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

export function ollamaBaseUrl(): string {
  const env = (getEnv("OLLAMA_BASE_URL") || "").trim();
  const base = env || DEFAULT_OLLAMA_BASE_URL;
  return base.replace(/\/+$/, "").replace(/\/(api|v1)$/, "");
}

export function isCloud(): boolean {
  try {
    return /(^|\.)ollama\.com$/i.test(new URL(ollamaBaseUrl()).hostname);
  } catch {
    return false;
  }
}

export function ollamaModel(): string {
  const m = getEnv("OLLAMA_MODEL")?.trim() || DEFAULT_OLLAMA_MODEL;
  // On ollama.com the "-cloud" suffix (used by local proxies) is not part of the name.
  return isCloud() ? m.replace(/[-:]cloud$/i, "") : m;
}

export function ollamaNumCtx(): number {
  const raw = getEnv("OLLAMA_NUM_CTX")?.trim();
  if (!raw) return DEFAULT_OLLAMA_NUM_CTX;
  const configured = Number(raw);
  if (!Number.isFinite(configured)) return DEFAULT_OLLAMA_NUM_CTX;
  return Math.max(512, Math.min(4096, Math.floor(configured)));
}

export function ollamaTimeoutMs(): number {
  const configured = Number(getEnv("OLLAMA_TIMEOUT_MS"));
  return Number.isFinite(configured) ? Math.max(OLLAMA_TIMEOUT_MS, configured) : OLLAMA_TIMEOUT_MS;
}

export function ollamaApiKeySet(): boolean {
  return Boolean(getEnv("OLLAMA_API_KEY") || getEnv("OLLAMA_API_KEY_3"));
}

export function ollamaHeaders(apiKeyEnv?: string): Record<string, string> {
  const key = (apiKeyEnv ? getEnv(apiKeyEnv) : undefined)
    || getEnv("OLLAMA_API_KEY")
    || getEnv("OLLAMA_API_KEY_3");
  if (isCloud() && !key) {
    throw new OllamaUnavailableError("OLLAMA_API_KEY is required when using Ollama Cloud.");
  }
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "true",
  };
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

function looksLikeHtml(body: string): boolean {
  const head = body.trimStart().slice(0, 200).toLowerCase();
  return head.startsWith("<!doctype") || head.startsWith("<html");
}

function describeBadBody(status: number, body: string): string {
  if (status === 401 || status === 403) return `Ollama rejected the API key (HTTP ${status}). Check OLLAMA_API_KEY.`;
  if (/does not support images|images? (are )?not supported|vision (is )?(not supported|disabled)/i.test(body)) {
    return `Model '${ollamaModel()}' cannot analyze images. Set OLLAMA_MODEL to a vision-capable Ollama model.`;
  }
  if (/ggml_backend_cpu_buffer_type_alloc_buffer|kv cache|failed to allocate buffer|out of memory/i.test(body)) {
    return "Ollama ran out of memory. Select a smaller model or lower OLLAMA_NUM_CTX (maximum 4096).";
  }
  if (/ERR_NGROK_3200/i.test(body) || status === 502 || status === 503 || status === 504) {
    return "Cannot reach your local Ollama server. Check that both `ollama serve` and your tunnel (ngrok) are running.";
  }
  if (status === 404 || /model.{0,80}(not found|does not exist|not available)/i.test(body)) {
    return `Model '${ollamaModel()}' not found on your Ollama server. Run \`ollama pull ${ollamaModel()}\` locally.`;
  }
  if (looksLikeHtml(body)) {
    return "Cannot reach your local Ollama server. Check that both `ollama serve` and your tunnel (ngrok) are running.";
  }
  return `Ollama returned HTTP ${status}: ${body.slice(0, 300)}`;
}

export function ollamaErrorMessage(status: number, body: string): string {
  return describeBadBody(status, body);
}

function requestSignal(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const abortParent = () => controller.abort(parent?.reason);
  if (parent?.aborted) abortParent();
  else parent?.addEventListener("abort", abortParent, { once: true });
  const timeout = setTimeout(() => controller.abort("timeout"), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      parent?.removeEventListener("abort", abortParent);
    },
  };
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
  numCtx?: number;
  json?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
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

export function chatEndpoint(): string {
  return `${ollamaBaseUrl()}/api/chat`;
}

export async function ollamaChat(
  messages: ChatMsg[],
  options: OllamaChatOptions = {},
): Promise<OllamaChatResult> {
  const model = (options.model || ollamaModel()).replace(isCloud() ? /[-:]cloud$/i : /$^/, "");
  const url = chatEndpoint();
  const started = Date.now();
  const temperature = typeof options.temperature === "number" ? options.temperature : 0.2;
  const requestedNumCtx = Number(options.numCtx ?? ollamaNumCtx());
  const numCtx = Number.isFinite(requestedNumCtx)
    ? Math.max(512, Math.min(4096, Math.floor(requestedNumCtx)))
    : DEFAULT_OLLAMA_NUM_CTX;
  const timeout = requestSignal(options.signal, Math.max(OLLAMA_TIMEOUT_MS, options.timeoutMs ?? ollamaTimeoutMs()));
  const body = {
    model,
    messages,
    stream: false,
    ...(options.json ? { format: "json" } : {}),
    options: {
      num_ctx: numCtx,
      temperature,
      ...(options.maxTokens ? { num_predict: options.maxTokens } : {}),
    },
  };

  try {
    const res = await fetch(url, { method: "POST", headers: ollamaHeaders(options.apiKeyEnv), signal: timeout.signal, body: JSON.stringify(body) });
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
    throw new OllamaUnavailableError(
      timeout.signal.aborted
        ? options.signal?.aborted
          ? "Ollama request was cancelled."
          : "Ollama took too long to respond. Check the server and tunnel, then retry."
        : "Cannot reach your local Ollama server. Check that both `ollama serve` and your tunnel (ngrok) are running.",
    );
  } finally {
    timeout.cleanup();
  }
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
  const apiKeySet = ollamaApiKeySet();
  if (cloud && !apiKeySet) {
    return { provider: "ollama", ok: false, model, baseUrl: base, apiKeySet, message: "OLLAMA_API_KEY is not set for Ollama Cloud." };
  }
  try {
    const timeout = requestSignal(undefined, 10_000);
    let res: Response;
    try {
      res = await fetch(`${base}/api/tags`, { headers: ollamaHeaders(), signal: timeout.signal });
    } finally {
      timeout.cleanup();
    }
    const raw = await res.text();
    if (!res.ok || looksLikeHtml(raw)) {
      return { provider: "ollama", ok: false, model, baseUrl: base, apiKeySet, message: `Could not reach Ollama: ${describeBadBody(res.status, raw)}.` };
    }
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* tolerate */ }
    const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.data) ? data.data : [];
    const models: string[] = list.map((m: any) => String(m?.name ?? m?.model ?? m?.id ?? "")).filter(Boolean);
    const modelAvailable = models.includes(model) || models.some((m) => m.startsWith(model));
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
      message: "Cannot reach your local Ollama server. Check that both `ollama serve` and your tunnel (ngrok) are running.",
    };
  }
}
