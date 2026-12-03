/// <reference lib="deno.ns" />

// Provider-agnostic AI abstraction used by the /ai edge function.
// Server-side only. Never import this from frontend code.

export type AiRole = "system" | "user" | "assistant";

export interface AiMessage {
  role: AiRole;
  content: string;
}

export interface AiChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface AiChatResult {
  text: string;
  provider: string;
  model: string;
}

export interface AiHealthResult {
  provider: string;
  ok: boolean;
  model: string;
  models?: string[];
  modelAvailable?: boolean;
  message?: string;
}

/** Every AI provider implements this interface. */
export interface AIProvider {
  readonly name: string;
  /** Multi-turn chat completion. */
  chat(messages: AiMessage[], options?: AiChatOptions): Promise<AiChatResult>;
  /** Single-prompt convenience wrapper. */
  generate(prompt: string, options?: AiChatOptions): Promise<AiChatResult>;
  /** Default model id for this provider. */
  getModel(): string;
  /** Cheap liveness/model availability probe. */
  healthCheck(): Promise<AiHealthResult>;
}

export type AiErrorCode =
  | "AI_BAD_REQUEST"
  | "AI_UNAUTHORIZED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "AI_MODEL_NOT_FOUND"
  | "AI_TIMEOUT"
  | "AI_EMPTY_RESPONSE"
  | "AI_PROVIDER_ERROR"
  | "AI_RATE_LIMITED"
  | "AI_NOT_CONFIGURED";

/** Normalized error, safe to return to clients (no internal details). */
export class AiError extends Error {
  code: AiErrorCode;
  status: number;
  /** Internal-only detail; logged server-side, never returned. */
  detail?: string;

  constructor(code: AiErrorCode, message: string, status = 502, detail?: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export function sanitizeMessages(input: unknown): AiMessage[] {
  if (!Array.isArray(input)) {
    throw new AiError("AI_BAD_REQUEST", "messages must be a non-empty array.", 400);
  }
  if (input.length === 0 || input.length > 50) {
    throw new AiError("AI_BAD_REQUEST", "Provide between 1 and 50 messages.", 400);
  }

  const out = input
    .filter(
      (m: any) =>
        m &&
        typeof m.content === "string" &&
        m.content.trim().length > 0 &&
        ["system", "user", "assistant"].includes(m.role),
    )
    .map((m: any) => ({ role: m.role as AiRole, content: String(m.content).slice(0, 8000) }));

  if (out.length === 0) {
    throw new AiError("AI_BAD_REQUEST", "No valid messages were provided.", 400);
  }

  return out;
}

export function clampTemperature(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0.7;
  return Math.min(2, Math.max(0, n));
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  providerName: string,
): Promise<Response> {
  const controller = new AbortController();
  const abortParent = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) abortParent();
  else init.signal?.addEventListener("abort", abortParent, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.toLowerCase().includes("abort")) {
      throw new AiError("AI_TIMEOUT", "The AI provider took too long to respond.", 504, `${providerName}: ${msg}`);
    }
    throw new AiError(
      "AI_PROVIDER_UNAVAILABLE",
      "The configured AI provider is currently unavailable.",
      503,
      `${providerName}: ${msg}`,
    );
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abortParent);
  }
}
