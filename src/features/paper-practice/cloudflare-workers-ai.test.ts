import { afterEach, expect, it, vi } from 'vitest';
import { cloudflareWorkersAiJson, parseCloudflareResponse } from '../../../supabase/functions/_shared/cloudflare-workers-ai.ts';

afterEach(() => vi.unstubAllGlobals());

it('keeps parsing legacy Cloudflare JSON envelopes', () => {
  expect(parseCloudflareResponse<{ questions: { id: string }[] }>({ result: { response: '{"questions":[{"id":"q1"}]}' } })).toEqual({ questions: [{ id: 'q1' }] });
});

it('never sends PaperPractice text requests to Cloudflare Workers AI', async () => {
  vi.stubGlobal('Deno', { env: { get: (name: string) => ({ Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef', Zscribe_paper_practice_API: 'cf-token', COHERE_API_KEY: 'cohere-key' }[name]) } });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('cohere.ai')) return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
    if (url.includes('localhost:11434')) return new Response('offline', { status: 502 });
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await expect(cloudflareWorkersAiJson<{ ok: boolean }>('system', 'question')).resolves.toMatchObject({ data: { ok: true }, provider: 'cohere' });
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('api.cloudflare.com'))).toBe(false);
});
