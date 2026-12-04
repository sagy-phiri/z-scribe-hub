import { parseJson } from './json.ts';

const PRIMARY_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const GROQ_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
const MAX_RETRY_AFTER_SECONDS = 12;
const RETRY_AFTER_PADDING_MS = 500;

type RuntimeEnv = typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
  Deno?: { env?: { get?: (name: string) => string | undefined } };
};

function getEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeEnv;
  if (runtime.Deno?.env?.get) return runtime.Deno.env.get(name);
  return runtime.process?.env?.[name];
}

export class CloudflareWorkersAiError extends Error {
  readonly errors: unknown[];

  constructor(
    readonly status: number,
    readonly responseBody: string,
    readonly model: string,
  ) {
    super(`Cloudflare Workers AI ${model} returned HTTP ${status}: ${responseBody}`);
    this.name = 'CloudflareWorkersAiError';
    const body = parseJson<{ errors?: unknown }>(responseBody);
    this.errors = Array.isArray(body?.errors) ? body.errors : [];
  }
}

type ProviderFailureDetails = {
  provider: string;
  message: string;
  model?: string;
  status?: number;
  errors?: unknown[];
  responseBody?: string;
};

class GroqApiError extends Error {
  readonly errors: unknown[];

  constructor(
    readonly model: string,
    readonly status: number | undefined,
    readonly responseBody: string,
    readonly retryAfter?: string | null,
  ) {
    super(`Groq ${model}${status ? ` returned HTTP ${status}` : ' request failed'}: ${responseBody}`);
    this.name = 'GroqApiError';
    const body = parseJson<{ errors?: unknown }>(responseBody);
    this.errors = Array.isArray(body?.errors) ? body.errors : [];
  }
}

function parseModelJson<T>(text: string): T | null {
  const parsed = parseJson<T>(text);
  if (parsed !== null) return parsed;

  const questionKey = text.indexOf('"questions"');
  const arrayStart = questionKey >= 0 ? text.indexOf('[', questionKey) : -1;
  if (arrayStart < 0) return null;

  const questions: unknown[] = [];
  let objectDepth = 0;
  let objectStart = -1;
  let inString = false;
  let escaped = false;
  for (let i = arrayStart + 1; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      if (objectDepth === 0) objectStart = i;
      objectDepth++;
    } else if (char === '}' && objectDepth > 0) {
      objectDepth--;
      if (objectDepth === 0 && objectStart >= 0) {
        const question = parseJson(text.slice(objectStart, i + 1));
        if (question && typeof question === 'object' && !Array.isArray(question)) questions.push(question);
        objectStart = -1;
      }
    } else if (char === ']' && objectDepth === 0) {
      break;
    }
  }
  return questions.length ? ({ questions } as T) : null;
}

function retryDelayMs(error: GroqApiError) {
  const header = error.retryAfter?.trim();
  let seconds = header ? Number(header) : Number.NaN;
  if (!Number.isFinite(seconds) && header) {
    const retryAt = Date.parse(header);
    if (Number.isFinite(retryAt)) seconds = Math.max(0, (retryAt - Date.now()) / 1000);
  }
  if (!Number.isFinite(seconds)) {
    const bodyDelay = error.responseBody.match(/Please try again in\s+([\d.]+)\s*s/i);
    seconds = bodyDelay ? Number(bodyDelay[1]) : 1.5;
  }
  return Math.min(MAX_RETRY_AFTER_SECONDS, Math.max(0, seconds)) * 1000 + RETRY_AFTER_PADDING_MS;
}

export class CloudflareAndGroqError extends Error {
  readonly cloudflare: ProviderFailureDetails;
  readonly groq: ProviderFailureDetails[];

  constructor(cloudflareError: unknown, groqErrors: GroqApiError[]) {
    const cloudflare = cloudflareError instanceof CloudflareWorkersAiError
      ? {
        provider: 'Cloudflare Workers AI',
        message: cloudflareError.message,
        model: cloudflareError.model,
        status: cloudflareError.status,
        errors: cloudflareError.errors,
        responseBody: cloudflareError.responseBody,
      }
      : {
        provider: 'Cloudflare Workers AI',
        message: cloudflareError instanceof Error ? cloudflareError.message : String(cloudflareError),
      };
    const groq = groqErrors.map(error => ({
      provider: 'Groq',
      message: error.message,
      model: error.model,
      ...(error.status ? { status: error.status } : {}),
      errors: error.errors,
      responseBody: error.responseBody,
    }));
    const detail = [
      `${cloudflare.provider}${cloudflare.status ? ` HTTP ${cloudflare.status}` : ''}: ${cloudflare.message}`,
      ...groq.map(error => `${error.provider}${error.status ? ` HTTP ${error.status}` : ''} (${error.model}): ${error.responseBody}`),
    ].join('; ');
    super(`Cloudflare Workers AI and Groq fallback failed. ${detail}`);
    this.name = 'CloudflareAndGroqError';
    this.cloudflare = cloudflare;
    this.groq = groq;
  }
}

export function parseCloudflareResponse<T>(payload: unknown): T {
  if (!payload || typeof payload !== 'object' || !('result' in payload)) {
    throw new Error('Cloudflare Workers AI returned an empty response.');
  }
  const result = payload.result;
  if (!result || typeof result !== 'object' || !('response' in result)) {
    throw new Error('Cloudflare Workers AI returned an empty response.');
  }
  const response = result.response;
  if (typeof response !== 'string') {
    throw new Error('Cloudflare Workers AI returned an empty response.');
  }

  const parsed = parseModelJson<T>(response);
  if (parsed === null) {
    throw new Error('Cloudflare Workers AI returned invalid JSON.');
  }
  return parsed;
}

// Compatibility export for older callers; Cloudflare is never used for text.
export async function cloudflareWorkersAiJson<T = unknown>(system: string, user: string, options: { signal?: AbortSignal; timeoutMs?: number } = {}) {
  const { callJsonResultWithFallback } = await import('./ai-providers.ts');
  return callJsonResultWithFallback<T>(system, user, { ...options, maxTokens: 2500, functionName: 'paper-question-provider' });
}
