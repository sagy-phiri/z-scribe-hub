/// <reference lib="deno.ns" />

import {
  AIProvider,
  AiChatOptions,
  AiChatResult,
  AiError,
  AiHealthResult,
  AiMessage,
  clampTemperature,
} from "./provider.ts";
import { ollamaBaseUrl, ollamaChat, ollamaHealth, ollamaModel } from "../ollama.ts";

/**
 * Ollama provider — the single AI backend for Z-Scribe.
 * Endpoint and model come from server-side env vars only (OLLAMA_BASE_URL / OLLAMA_MODEL).
 */
export class OllamaProvider implements AIProvider {
  readonly name = "ollama";

  getModel(): string {
    return ollamaModel();
  }

  async chat(messages: AiMessage[], options: AiChatOptions = {}): Promise<AiChatResult> {
    try {
      const out = await ollamaChat(messages, {
        model: options.model,
        temperature: clampTemperature(options.temperature),
        maxTokens: options.maxTokens,
      });
      return { text: out.text, provider: this.name, model: out.model };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new AiError(
        "AI_PROVIDER_UNAVAILABLE",
        "The AI server is not reachable right now. Please try again shortly.",
        503,
        msg,
      );
    }
  }

  generate(prompt: string, options: AiChatOptions = {}): Promise<AiChatResult> {
    return this.chat([{ role: "user", content: String(prompt ?? "") }], options);
  }

  async healthCheck(): Promise<AiHealthResult> {
    const h = await ollamaHealth();
    return {
      provider: this.name,
      ok: h.ok,
      model: h.model,
      models: (h as any).models,
      modelAvailable: (h as any).modelAvailable,
      message: `${h.message} (${ollamaBaseUrl()})`,
    };
  }
}
