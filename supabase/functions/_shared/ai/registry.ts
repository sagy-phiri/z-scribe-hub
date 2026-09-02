/// <reference lib="deno.ns" />

import { AIProvider } from "./provider.ts";
import { OllamaProvider } from "./ollama.ts";

export type ProviderId = "ollama";

/** Ollama is the only AI provider. Cloud providers are removed. */
const FACTORIES: Record<ProviderId, () => AIProvider> = {
  ollama: () => new OllamaProvider(),
};

export function getConfiguredProviderId(): ProviderId {
  return "ollama";
}

export function getProvider(_id: ProviderId = "ollama"): AIProvider {
  return FACTORIES.ollama();
}
