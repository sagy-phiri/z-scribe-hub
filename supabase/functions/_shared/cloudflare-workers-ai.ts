import { parseJson } from './json.ts';

const PRIMARY_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const FALLBACK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAY_MS = 1500;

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
  const accountId = Deno.env.get('Zscribe_paper_practice_ID')?.trim();
  const apiToken = Deno.env.get('Zscribe_paper_practice_API')?.trim();
  if (!accountId || !apiToken) {
    throw new Error('CLOUDFLARE_NOT_CONFIGURED');
  }
  if (!/^[a-f0-9]{32}$/i.test(accountId)) {
    throw new Error('Zscribe_paper_practice_ID must be your 32-character Cloudflare Account ID, not your API token');
  }

  const url = (model: string) =>
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;
  const request = async (model: string) => {
    const response = await fetch(url(model), {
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
    });

    if (!response.ok) {
      throw new CloudflareWorkersAiError(response.status, await response.text(), model);
    }

    return { data: parseCloudflareResponse<T>(await response.json()), model };
  };

  try {
    return await request(PRIMARY_MODEL);
  } catch (error) {
    if (!(error instanceof CloudflareWorkersAiError) || !RETRYABLE_STATUSES.has(error.status)) {
      throw error;
    }
    console.warn('Cloudflare Workers AI primary model failed; retrying', {
      status: error.status,
      responseBody: error.responseBody,
      model: error.model,
    });
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
  }

  try {
    return await request(PRIMARY_MODEL);
  } catch (error) {
    if (error instanceof CloudflareWorkersAiError) {
      console.warn('Cloudflare Workers AI primary model retry failed; trying fallback', {
        status: error.status,
        responseBody: error.responseBody,
        model: error.model,
      });
    } else {
      console.warn('Cloudflare Workers AI primary model retry failed; trying fallback', {
        error: error instanceof Error ? error.message : String(error),
        model: PRIMARY_MODEL,
      });
    }
  }

  return request(FALLBACK_MODEL);
}
