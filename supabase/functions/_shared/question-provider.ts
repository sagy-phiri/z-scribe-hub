import { callJsonResultWithFallback } from './ai-providers.ts';

// Shared question-generation and classification provider entry points.
export async function questionJson(
  system: string,
  user: string,
  options: { model?: string; temperature?: number; maxTokens?: number; timeoutMs?: number; signal?: AbortSignal } = {},
) {
  return await callJsonResultWithFallback<Record<string, unknown>>(system, user, {
    ...options,
    functionName: "question-provider",
  });
}