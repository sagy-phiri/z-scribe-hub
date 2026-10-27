import { ollamaChat, parseJson, type OllamaChatOptions } from './ollama.ts';
import { geminiAvailable, geminiJson } from './gemini.ts';

// Both assessment authoring and paper classification use the same question keys/failover.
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