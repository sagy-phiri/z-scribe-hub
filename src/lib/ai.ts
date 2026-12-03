import { supabase } from "@/integrations/supabase/client";

export type AiRole = "system" | "user" | "assistant";

export interface AiMessage {
  role: AiRole;
  content: string;
}

export interface AiChatSuccess {
  ok: true;
  content: string;
  provider: string;
  model: string;
}

export interface AiChatFailure {
  ok: false;
  code: string;
  message: string;
}

export type AiChatOutcome = AiChatSuccess | AiChatFailure;

export interface AiHealth {
  provider: string;
  ok: boolean;
  model: string;
  mode?: "cloud" | "custom";
  temperature?: number;
  models?: string[];
  modelAvailable?: boolean;
  baseUrl?: string;
  apiKeySet?: boolean;
  configuredProviders?: string[];
  message?: string;
}

export interface AiTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKeySet?: boolean;
  authHeaderSent?: string;
  headerSource?: string;
  httpStatus?: number | null;
  latencyMs?: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  output?: string;
  message?: string;
  detail?: string;
}

const GENERIC_FAILURE: AiChatFailure = {
  ok: false,
  code: "AI_UNAVAILABLE",
  message: "AI help is temporarily unavailable. You can keep studying saved summaries and questions.",
};

function unwrapError(error: unknown, data: unknown): AiChatFailure {
  const payload = data && typeof data === "object" && "error" in data ? data.error : undefined;
  if (payload && typeof payload === "object" && "message" in payload && payload.message) {
    const code = "code" in payload ? payload.code : undefined;
    return { ok: false, code: String(code ?? "AI_ERROR"), message: String(payload.message) };
  }
  if (error) return GENERIC_FAILURE;
  return GENERIC_FAILURE;
}

/** Provider-agnostic chat call using the server-side provider fallback chain. Never throws. */
export async function aiChat(
  messages: AiMessage[],
  options: { model?: string; temperature?: number; maxTokens?: number } = {},
): Promise<AiChatOutcome> {
  try {
    const { data, error } = await supabase.functions.invoke("ai", {
      body: { action: "chat", messages, ...options },
    });
    if (error || !data?.success) return unwrapError(error, data);
    return {
      ok: true,
      content: String(data.data?.content ?? ""),
      provider: String(data.data?.provider ?? "unknown"),
      model: String(data.data?.model ?? "unknown"),
    };
  } catch {
    return GENERIC_FAILURE;
  }
}

/** Single-prompt convenience wrapper. */
export function aiGenerate(
  prompt: string,
  options: { model?: string; temperature?: number; maxTokens?: number } = {},
): Promise<AiChatOutcome> {
  return aiChat([{ role: "user", content: prompt }], options);
}

/** Provider/model health probe for admin screens. Never throws. */
export async function aiHealth(): Promise<AiHealth> {
  try {
    const { data, error } = await supabase.functions.invoke("ai", { body: { action: "health" } });
    if (error || !data?.success) {
      return { provider: "ollama", ok: false, model: "unknown", message: "Could not reach the AI service." };
    }
    return data.data as AiHealth;
  } catch {
    return { provider: "ollama", ok: false, model: "unknown", message: "Could not reach the AI service." };
  }
}

/** Admin connection test with latency + token metrics. Never throws, never returns secrets. */
export async function aiTest(prompt: string): Promise<AiTestResult> {
  try {
    const { data, error } = await supabase.functions.invoke("ai", { body: { action: "test", prompt } });
    if (error) {
      return { ok: false, message: "Could not reach the AI service.", detail: error.message };
    }
    if (!data?.success) {
      return {
        ok: false,
        message: String(data?.error?.message ?? "The AI endpoint did not respond."),
        detail: data?.error?.detail ? String(data.error.detail) : undefined,
        baseUrl: data?.data?.baseUrl,
        model: data?.data?.model,
        apiKeySet: data?.data?.apiKeySet,
      };
    }
    return { ok: true, ...(data.data as Omit<AiTestResult, "ok">) };
  } catch (e) {
    return { ok: false, message: "Could not reach the AI service.", detail: e instanceof Error ? e.message : undefined };
  }
}
