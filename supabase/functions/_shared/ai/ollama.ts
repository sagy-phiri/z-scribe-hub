/// <reference lib="deno.ns" />

import {
  AIProvider,
  AiChatOptions,
  AiChatResult,
  AiError,
  AiHealthResult,
  AiMessage,
  clampTemperature,
  fetchWithTimeout,
} from "./provider.ts";

const DEFAULT_TIMEOUT_MS = 60000;

/**
 * Local / self-hosted Ollama provider.
 * Base URL and model come from server-side env vars ONLY — never from the request body.
 */
export class OllamaProvider implements AIProvider {
  readonly name = "ollama";
  private baseUrl: string;
  private defaultModel: string;
  private allowedModels: string[];

  constructor() {
    this.baseUrl = (Deno.env.get("OLLAMA_BASE_URL") || "http://127.0.0.1:11435").replace(/\/+$/, "");
    this.defaultModel = Deno.env.get("OLLAMA_MODEL") || "llama3.2:latest";
    this.allowedModels = (Deno.env.get("OLLAMA_ALLOWED_MODELS") || this.defaultModel)
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
  }

  getModel(): string {
    return this.defaultModel;
  }

  /** Only server-allowlisted models may be requested by clients. */
  private resolveModel(requested?: string): string {
    if (!requested) return this.defaultModel;
    const wanted = String(requested).trim();
    if (this.allowedModels.includes(wanted)) return wanted;
    throw new AiError("AI_BAD_REQUEST", "The requested model is not available.", 400, `model=${wanted}`);
  }

  async chat(messages: AiMessage[], options: AiChatOptions = {}): Promise<AiChatResult> {
    const model = this.resolveModel(options.model);

    const res = await fetchWithTimeout(
      `${this.baseUrl}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: {
            temperature: clampTemperature(options.temperature),
            ...(options.maxTokens ? { num_predict: options.maxTokens } : {}),
          },
        }),
      },
      DEFAULT_TIMEOUT_MS,
      this.name,
    );

    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 500);
      if (res.status === 404 || /model .*not found|pull the model/i.test(body)) {
        throw new AiError("AI_MODEL_NOT_FOUND", `The model "${model}" is not installed on the AI server.`, 404, body);
      }
      if (res.status === 429) {
        throw new AiError("AI_RATE_LIMITED", "The AI provider is busy. Please try again shortly.", 429, body);
      }
      throw new AiError("AI_PROVIDER_ERROR", "The AI provider returned an error.", 502, `${res.status}: ${body}`);
    }

    const data = await res.json().catch(() => null) as any;
    const text = String(data?.message?.content ?? data?.response ?? "").trim();

    if (!text) {
      throw new AiError("AI_EMPTY_RESPONSE", "The AI provider returned an empty response.", 502);
    }

    return { text, provider: this.name, model };
  }

  generate(prompt: string, options: AiChatOptions = {}): Promise<AiChatResult> {
    return this.chat([{ role: "user", content: String(prompt ?? "") }], options);
  }

  async healthCheck(): Promise<AiHealthResult> {
    try {
      const res = await fetchWithTimeout(`${this.baseUrl}/api/tags`, { method: "GET" }, 8000, this.name);
      if (!res.ok) {
        return {
          provider: this.name,
          ok: false,
          model: this.defaultModel,
          message: "The configured AI provider is currently unavailable.",
        };
      }
      const data = await res.json().catch(() => null) as any;
      const models: string[] = Array.isArray(data?.models)
        ? data.models.map((m: any) => String(m?.name ?? "")).filter(Boolean)
        : [];
      const modelAvailable = models.includes(this.defaultModel);
      return {
        provider: this.name,
        ok: true,
        model: this.defaultModel,
        models,
        modelAvailable,
        message: modelAvailable
          ? `Model ${this.defaultModel} is available.`
          : `Model ${this.defaultModel} is not installed on the AI server.`,
      };
    } catch (e) {
      const code = e instanceof AiError ? e.code : "AI_PROVIDER_UNAVAILABLE";
      return {
        provider: this.name,
        ok: false,
        model: this.defaultModel,
        message:
          code === "AI_TIMEOUT"
            ? "The AI provider did not respond in time."
            : "The configured AI provider is currently unavailable.",
      };
    }
  }
}
