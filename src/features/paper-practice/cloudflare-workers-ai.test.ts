import { afterEach, expect, it, vi } from 'vitest';
import {
  cloudflareWorkersAiJson,
  parseCloudflareResponse,
} from '../../../supabase/functions/_shared/cloudflare-workers-ai.ts';

afterEach(() => {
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
    Zscribe_paper_practice_ID: 'test-account-id',
    Zscribe_paper_practice_API: 'test-api-token',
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
  expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-api-token' });
  expect(JSON.parse(init?.body as string)).toEqual({
    messages: [
      { role: 'system', content: 'system prompt' },
      { role: 'user', content: 'user prompt' },
    ],
    response_format: { type: 'json_object' },
  });
});
