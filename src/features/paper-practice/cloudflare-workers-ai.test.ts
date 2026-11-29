import { afterEach, expect, it, vi } from 'vitest';
import {
  CloudflareWorkersAiError,
  cloudflareWorkersAiJson,
  parseCloudflareResponse,
} from '../../../supabase/functions/_shared/cloudflare-workers-ai.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('parses JSON from the Cloudflare Workers AI result.response envelope', () => {
  expect(parseCloudflareResponse<{ questions: { id: string }[] }>({
    result: { response: '{"questions":[{"id":"q1"}]}' },
  })).toEqual({ questions: [{ id: 'q1' }] });
});

it('rejects missing or invalid Cloudflare JSON responses', () => {
  expect(() => parseCloudflareResponse({ result: {} })).toThrow('empty response');
  expect(() => parseCloudflareResponse({ result: { response: 'not json' } })).toThrow('invalid JSON');
});

it('uses the configured PaperPractice secrets and requested Workers AI endpoint', async () => {
  const envGet = vi.fn((name: string) => ({
    Zscribe_paper_practice_ID: '  0123456789abcdef0123456789abcdef  ',
    Zscribe_paper_practice_API: '  test-api-token  ',
  }[name]));
  vi.stubGlobal('Deno', { env: { get: envGet } });
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify({ result: { response: '{"ok":true}' } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  const result = await cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  expect(result.data).toEqual({ ok: true });
  expect(envGet).toHaveBeenNthCalledWith(1, 'Zscribe_paper_practice_ID');
  expect(envGet).toHaveBeenNthCalledWith(2, 'Zscribe_paper_practice_API');

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.1-8b-instruct');
  expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-api-token' });
  expect(JSON.parse(init?.body as string)).toEqual({
    messages: [
      {
        role: 'system',
        content: 'system prompt\n\nReturn valid JSON only. Do not include markdown fences or text outside the JSON object.',
      },
      { role: 'user', content: 'user prompt' },
    ],
    max_tokens: 1500,
  });
});

it('retries a transient primary failure once and then uses the verified fallback', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? '0123456789abcdef0123456789abcdef' : 'test-api-token' },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('primary overloaded', { status: 503 }))
    .mockResolvedValueOnce(new Response('primary still overloaded', { status: 503 }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ result: { response: '{"ok":true}' } }),
      { status: 200 },
    ));
  vi.stubGlobal('fetch', fetchMock);

  const resultPromise = cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  await vi.advanceTimersByTimeAsync(1500);
  const result = await resultPromise;

  expect(result).toEqual({ data: { ok: true }, model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.1-8b-instruct',
    'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.1-8b-instruct',
    'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  ]);
  for (const [, init] of fetchMock.mock.calls) {
    expect(JSON.parse(init?.body as string).max_tokens).toBe(1500);
  }
});

it('preserves the final Cloudflare HTTP status and response body on failure', async () => {
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? '0123456789abcdef0123456789abcdef' : 'test-api-token' },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('model unavailable', { status: 404 })));

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt')).rejects.toMatchObject({
    status: 404,
    responseBody: 'model unavailable',
    model: '@cf/meta/llama-3.1-8b-instruct',
  } satisfies Partial<CloudflareWorkersAiError>);
});

it('extracts Cloudflare API error entries without masking the original status', async () => {
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? '0123456789abcdef0123456789abcdef' : 'test-api-token' },
  });
  const errors = [{ code: 10000, message: 'Invalid account ID' }];
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ errors }), { status: 403 })));

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt')).rejects.toMatchObject({
    status: 403,
    errors,
    model: '@cf/meta/llama-3.1-8b-instruct',
  } satisfies Partial<CloudflareWorkersAiError>);
});

it('rejects a swapped or malformed Account ID before making a request', async () => {
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? 'api-token-was-put-in-account-id' : 'test-api-token' },
  });
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt'))
    .rejects.toThrow('Zscribe_paper_practice_ID must be your 32-character Cloudflare Account ID, not your API token');
  expect(fetchMock).not.toHaveBeenCalled();
});
