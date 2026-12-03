import { ollamaChat, parseJson, type OllamaChatOptions } from './ollama.ts';

// Shared question-generation and classification provider entry points.
export async function questionJson(system: string, user: string, options: OllamaChatOptions = {}) {
  const result = await ollamaChat([{ role: 'system', content: system }, { role: 'user', content: user }], { ...options, json: true });
  const data = parseJson(result.text);
  if (!data) throw new Error('Question provider returned incomplete JSON.');
  return { data, provider: result.provider, model: result.model };
}