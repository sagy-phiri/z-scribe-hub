import { parseJson } from './json.ts';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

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
  const accountId = Deno.env.get('Zscribe_paper_practice_ID');
  const apiToken = Deno.env.get('Zscribe_paper_practice_API');
  if (!accountId || !apiToken) {
    throw new Error('CLOUDFLARE_NOT_CONFIGURED');
  }

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${MODEL}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
      }),
    },
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(`CLOUDFLARE_API_ERROR ${response.status}: ${detail}`);
  }

  return {
    data: parseCloudflareResponse<T>(await response.json()),
    model: MODEL,
  };
}
