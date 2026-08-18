/// <reference lib="deno.ns" />

import { AIProvider, AiError } from "./provider.ts";
import { OllamaProvider } from "./ollama.ts";
import { CloudChainProvider } from "./cloud.ts";

export type ProviderId = "ollama" | "cloud";

/**
 * Provider factory. Add new providers (gemini, openai, openrouter, ...) here —
 * consumers of the /ai endpoint never change.
 */
const FACTORIES: Record<ProviderId, () => AIProvider> = {
  ollama: () => new OllamaProvider(),
  cloud: () => new CloudChainProvider(),
};

export function getConfiguredProviderId(): ProviderId {
  const raw = (Deno.env.get("AI_PROVIDER") || "cloud").trim().toLowerCase();
  if (raw in FACTORIES) return raw as ProviderId;
  return "cloud";
}

export function getProvider(id: ProviderId = getConfiguredProviderId()): AIProvider {
  const factory = FACTORIES[id];
  if (!factory) {
    throw new AiError("AI_NOT_CONFIGURED", "No AI provider is configured.", 500, `unknown provider ${id}`);
  }
  return factory();
}
