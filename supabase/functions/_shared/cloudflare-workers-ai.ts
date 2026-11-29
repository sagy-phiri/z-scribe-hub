import { parseJson } from './json.ts';

const PRIMARY_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const GROQ_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'];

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
  ) {
    super(`Groq ${model}${status ? ` returned HTTP ${status}` : ' request failed'}: ${responseBody}`);
    this.name = 'GroqApiError';
    const body = parseJson<{ errors?: unknown }>(responseBody);
    this.errors = Array.isArray(body?.errors) ? body.errors : [];
  }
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

  const parsed = parseJson<T>(response);
  if (parsed === null) {
    throw new Error('Cloudflare Workers AI returned invalid JSON.');
  }
  return parsed;
}

export async function cloudflareWorkersAiJson<T = unknown>(system: string, user: string) {
  let cloudflareError: unknown;
  try {
    const accountId = Deno.env.get('Zscribe_paper_practice_ID')?.trim();
    const apiToken = Deno.env.get('Zscribe_paper_practice_API')?.trim();
    if (!accountId || !apiToken) throw new Error('CLOUDFLARE_NOT_CONFIGURED');
    if (!/^[a-f0-9]{32}$/i.test(accountId)) {
      throw new Error('Zscribe_paper_practice_ID must be your 32-character Cloudflare Account ID, not your API token');
    }

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${PRIMARY_MODEL}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content: `${system}\n\nReturn valid JSON only. Do not include markdown fences or text outside the JSON object.`,
            },
            { role: 'user', content: user },
          ],
          max_tokens: 1500,
        }),
      },
    );

    if (!response.ok) {
      throw new CloudflareWorkersAiError(response.status, await response.text(), PRIMARY_MODEL);
    }

    return {
      data: parseCloudflareResponse<T>(await response.json()),
      model: PRIMARY_MODEL,
      provider: 'cloudflare-workers-ai',
    };
  } catch (error) {
    cloudflareError = error;
    console.warn('Cloudflare Workers AI failed; falling back to Groq', {
      error: error instanceof Error ? error.message : String(error),
      status: error instanceof CloudflareWorkersAiError ? error.status : undefined,
      model: error instanceof CloudflareWorkersAiError ? error.model : PRIMARY_MODEL,
    });
  }

  const apiKey = Deno.env.get('GROQ_API_KEY')?.trim();
  if (!apiKey) {
    throw new CloudflareAndGroqError(cloudflareError, [
      new GroqApiError(GROQ_MODELS[0], undefined, 'GROQ_API_KEY is not configured'),
    ]);
  }

  const groqErrors: GroqApiError[] = [];
  for (const model of GROQ_MODELS) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: `${system}\n\nReturn valid JSON only. Do not include markdown fences or text outside the JSON object.`,
            },
            { role: 'user', content: user },
          ],
          max_tokens: 1500,
        }),
      });

      if (!response.ok) {
        throw new GroqApiError(model, response.status, await response.text());
      }

      const body = await response.json();
      const content = body?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        throw new GroqApiError(model, undefined, 'Groq response did not contain choices[0].message.content');
      }
      const data = parseJson<T>(content);
      if (data === null) {
        throw new GroqApiError(model, undefined, 'Groq response content was not valid JSON');
      }
      return { data, model, provider: 'groq' };
    } catch (error) {
      const failure = error instanceof GroqApiError
        ? error
        : new GroqApiError(model, undefined, error instanceof Error ? error.message : String(error));
      groqErrors.push(failure);
      console.warn('Groq fallback model failed', {
        model,
        status: failure.status,
        responseBody: failure.responseBody,
      });
    }
  }

  throw new CloudflareAndGroqError(cloudflareError, groqErrors);
}
