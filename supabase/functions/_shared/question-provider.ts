import { ollamaChat, parseJson, type OllamaChatOptions } from './ollama.ts';
import { geminiAvailable, geminiJson } from './gemini.ts';
import { cloudflareWorkersAiJson } from './cloudflare-workers-ai.ts';

// Shared question-generation and classification provider entry points.
export async function questionJson(system: string, user: string, options: OllamaChatOptions = {}) {
  try {
    const result = await ollamaChat([{ role: 'system', content: system }, { role: 'user', content: user }], { ...options, json: true });
    const data = parseJson(result.text);
    if (!data) throw new Error('Question provider returned incomplete JSON.');
    return { data, provider: result.provider, model: result.model };
  } catch (error) {
    if (!geminiAvailable()) throw error;
    const result = await geminiJson(system, user);
    return { data: result.data, provider: 'gemini', model: result.model };
  }
}

export async function cloudflareQuestionJson(system: string, user: string) {
  const result = await cloudflareWorkersAiJson(system, user);
  return { ...result, provider: 'cloudflare-workers-ai' };
}