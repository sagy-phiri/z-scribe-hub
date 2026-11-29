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
    Zscribe_paper_practice_ID: '  test-account-id  ',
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
  expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/run/@cf/meta/llama-3.1-8b-instruct-fast');
  expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-api-token' });
  expect(JSON.parse(init?.body as string)).toEqual({
    messages: [
      {
        role: 'system',
        content: 'system prompt\n\nReturn valid JSON only. Do not include markdown fences or text outside the JSON object.',
      },
      { role: 'user', content: 'user prompt' },
    ],
  });
});

it('retries a transient primary failure once and then uses the Qwen fallback', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? 'test-account-id' : 'test-api-token' },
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

  expect(result).toEqual({ data: { ok: true }, model: '@cf/qwen/qwen2.5-7b-instruct-fast' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    'https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/run/@cf/meta/llama-3.1-8b-instruct-fast',
    'https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/run/@cf/meta/llama-3.1-8b-instruct-fast',
    'https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/run/@cf/qwen/qwen2.5-7b-instruct-fast',
  ]);
});

it('preserves the final Cloudflare HTTP status and response body on failure', async () => {
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? 'test-account-id' : 'test-api-token' },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('model unavailable', { status: 404 })));

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt')).rejects.toMatchObject({
    status: 404,
    responseBody: 'model unavailable',
    model: '@cf/meta/llama-3.1-8b-instruct-fast',
  } satisfies Partial<CloudflareWorkersAiError>);
});

it('extracts Cloudflare API error entries without masking the original status', async () => {
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => name.endsWith('_ID') ? 'test-account-id' : 'test-api-token' },
  });
  const errors = [{ code: 10000, message: 'Invalid account ID' }];
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ errors }), { status: 403 })));

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt')).rejects.toMatchObject({
    status: 403,
    errors,
    model: '@cf/meta/llama-3.1-8b-instruct-fast',
  } satisfies Partial<CloudflareWorkersAiError>);
});
