/// <reference lib="deno.ns" />

/**
 * Z-Scribe AI provider layer — OLLAMA ONLY.
 *
 * All cloud providers (Lovable AI Gateway, Gemini, OpenRouter, Groq, OpenAI,
 * Together, HuggingFace, Replicate, ...) have been removed. Lovable AI is off
 * until the workspace has credits again. Every AI feature routes to Ollama at
 * OLLAMA_BASE_URL with model OLLAMA_MODEL.
 *
 * The exported surface is kept identical so existing edge functions keep working.
 */

import {
  ChatMsg,
  ollamaChat,
  ollamaModel,
  OllamaUnavailableError,
  parseJson,
} from "./ollama.ts";

export type { ChatMsg };

export type ProviderResult = { text: string; provider: string; model: string };
export type ImageProviderResult = { base64: string; mimeType: string; provider: string; model: string };

export const PROVIDERS = { ollama: true } as const;
export const IMAGE_PROVIDERS = {} as const;
export const DEFAULT_TEXT_PRIORITY = ["ollama"];
export const DEFAULT_IMAGE_PRIORITY: string[] = [];
export const DEFAULT_PRIORITY = DEFAULT_TEXT_PRIORITY;

export const FRIENDLY_CREDITS_MESSAGE =
  "AI help is temporarily paused. Z-Scribe still works — keep using saved summaries, practice questions and progress tracking.";

export const AI_OFFLINE_MESSAGE =
  "The Ollama AI server is not reachable right now. Start `ollama serve` or check your tunnel, then try again.";

export function safeJSON<T = any>(text: string): T | null {
  return parseJson<T>(text);
}

export async function callWithFallback(
  messages: ChatMsg[],
  opts: {
    priority?: string[];
    allowLovable?: boolean;
    enabledMap?: Map<string, boolean>;
    recordStatus?: (provider: string, success: boolean, error?: string) => void;
    functionName?: string;
    userId?: string;
    temperature?: number;
    maxTokens?: number;
    model?: string;
    json?: boolean;
  } = {},
): Promise<ProviderResult> {
  try {
    const out = await ollamaChat(messages, {
      model: opts.model,
      temperature: opts.temperature,
      maxTokens: opts.maxTokens,
      json: opts.json,
    });
    opts.recordStatus?.("ollama", true);
    console.log(`[ai] ollama ok fn=${opts.functionName ?? "-"} model=${out.model} ms=${out.latencyMs}`);
    return { text: out.text, provider: "ollama", model: out.model };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    opts.recordStatus?.("ollama", false, msg);
    console.error(`[ai] ollama failed fn=${opts.functionName ?? "-"}: ${msg}`);
    const err = new Error(AI_OFFLINE_MESSAGE) as Error & { code?: string; detail?: string };
    err.code = "AI_PROVIDER_UNAVAILABLE";
    err.detail = msg;
    throw err;
  }
}

export async function callJsonWithFallback<T = any>(
  systemPrompt: string,
  userPrompt: string,
  opts: { functionName?: string; userId?: string; priority?: string[]; model?: string } = {},
): Promise<T> {
  const out = await callWithFallback(
    [
      {
        role: "system",
        content: `${systemPrompt}

IMPORTANT:
Reply with VALID JSON ONLY.
No markdown fences.
No commentary.
No explanation outside JSON.`,
      },
      { role: "user", content: userPrompt },
    ],
    { ...opts, json: true },
  );

  const parsed = safeJSON<T>(out.text);
  if (parsed === null) throw new Error("Invalid JSON response from AI");
  return parsed;
}

/**
 * Image generation is unavailable: it required cloud providers which are now
 * removed. Ollama text models cannot produce images.
 */
export async function callImageWithFallback(_prompt: string): Promise<ImageProviderResult> {
  const err = new Error(
    "AI image generation is disabled — only the local Ollama text model is enabled.",
  ) as Error & { code?: string };
  err.code = "AI_IMAGE_DISABLED";
  throw err;
}

export function creditsExhaustedResponse(corsHeaders: Record<string, string>) {
  return new Response(
    JSON.stringify({ error: AI_OFFLINE_MESSAGE, code: "AI_PROVIDER_UNAVAILABLE" }),
    { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

export function isCreditsExhaustedError(e: unknown): boolean {
  if (e instanceof OllamaUnavailableError) return true;
  const code = e && typeof e === "object" ? (e as any).code : undefined;
  return code === "AI_CREDITS_EXHAUSTED" || code === "AI_PROVIDER_UNAVAILABLE";
}

export { ollamaModel };
