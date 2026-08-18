/// <reference lib="deno.ns" />

import { callWithFallback } from "../ai-providers.ts";
import {
  AIProvider,
  AiChatOptions,
  AiChatResult,
  AiError,
  AiHealthResult,
  AiMessage,
} from "./provider.ts";

/**
 * Adapter over Z-Scribe's existing multi-provider cloud chain
 * (Gemini → OpenRouter → Groq → ... ) so the unified /ai endpoint
 * can serve production traffic without any frontend changes.
 *
 * Selected with AI_PROVIDER=cloud (default when AI_PROVIDER is unset).
 */
export class CloudChainProvider implements AIProvider {
  readonly name = "cloud";

  getModel(): string {
    return "auto";
  }

  async chat(messages: AiMessage[], options: AiChatOptions = {}): Promise<AiChatResult> {
    try {
      const out = await callWithFallback(messages, { functionName: "ai" });
      return { text: out.text, provider: out.provider, model: out.model };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("AI_CREDITS_EXHAUSTED")) {
        throw new AiError("AI_RATE_LIMITED", "AI help is temporarily paused. Please try again later.", 429, msg);
      }
      throw new AiError(
        "AI_PROVIDER_UNAVAILABLE",
        "The configured AI provider is currently unavailable.",
        503,
        msg.slice(0, 500),
      );
    }
  }

  generate(prompt: string, options: AiChatOptions = {}): Promise<AiChatResult> {
    return this.chat([{ role: "user", content: String(prompt ?? "") }], options);
  }

  async healthCheck(): Promise<AiHealthResult> {
    // A real generation is the only reliable probe here, and it costs credits,
    // so report configuration state instead.
    const configured = [
      "GEMINI_API_KEY",
      "OPENROUTER_API_KEY",
      "GROQ_API_KEY",
      "OPENAI_API_KEY",
      "LOVABLE_API_KEY",
    ].some((k) => !!Deno.env.get(k));

    return {
      provider: this.name,
      ok: configured,
      model: this.getModel(),
      modelAvailable: configured,
      message: configured ? "Cloud provider chain is configured." : "No cloud AI provider is configured.",
    };
  }
}
