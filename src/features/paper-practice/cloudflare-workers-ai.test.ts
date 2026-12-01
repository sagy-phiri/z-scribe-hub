import { afterEach, expect, it, vi } from 'vitest';
import {
  CloudflareAndGroqError,
  cloudflareWorkersAiJson,
  parseCloudflareResponse,
} from '../../../supabase/functions/_shared/cloudflare-workers-ai.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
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
  expect(result).toMatchObject({ data: { ok: true }, provider: 'cloudflare-workers-ai' });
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
    max_tokens: 2500,
    temperature: 0.1,
  });
});

it('falls back to Groq when Cloudflare reaches its neuron quota', async () => {
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({
      errors: [{ code: 4006, message: 'Daily neuron limit reached' }],
    }), { status: 429 }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      { status: 200 },
    ));
  vi.stubGlobal('fetch', fetchMock);

  const result = await cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');

  expect(result).toEqual({ data: { ok: true }, model: 'qwen/qwen3.8-27b', provider: 'groq' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
    'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.1-8b-instruct',
    'https://api.groq.com/openai/v1/chat/completions',
  ]);
  const [groqUrl, groqInit] = fetchMock.mock.calls[1];
  expect(groqUrl).toBe('https://api.groq.com/openai/v1/chat/completions');
  expect(groqInit?.headers).toMatchObject({ Authorization: 'Bearer test-groq-token' });
  expect(JSON.parse(groqInit?.body as string)).toMatchObject({
    model: 'qwen/qwen3.8-27b',
    max_tokens: 2500,
    temperature: 0.1,
  });
});

it('rotates through Groq models in order when one model fails', async () => {
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('Cloudflare busy', { status: 503 }))
    .mockResolvedValueOnce(new Response('Groq model unavailable', { status: 404 }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ choices: [{ message: { content: '```json\n{"ok":true}\n```' } }] }),
      { status: 200 },
    ));
  vi.stubGlobal('fetch', fetchMock);

  const result = await cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  expect(result).toEqual({ data: { ok: true }, model: 'openai/gpt-oss-20b', provider: 'groq' });
  for (const [index, model] of [[1, 'qwen/qwen3.8-27b'], [2, 'openai/gpt-oss-20b']] as const) {
    const body = JSON.parse(fetchMock.mock.calls[index][1]?.body as string);
    expect(body.model).toBe(model);
    expect(body.max_tokens).toBe(2500);
    expect(body.temperature).toBe(0.1);
  }
});

it('retries a Groq 429 using retry-after before rotating models', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('Cloudflare busy', { status: 503 }))
    .mockResolvedValueOnce(new Response('rate limited', {
      status: 429,
      headers: { 'retry-after': '2' },
    }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      { status: 200 },
    ));
  vi.stubGlobal('fetch', fetchMock);

  const resultPromise = cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  await vi.advanceTimersByTimeAsync(2500);
  const result = await resultPromise;
  expect(result).toEqual({ data: { ok: true }, model: 'qwen/qwen3.8-27b', provider: 'groq' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock.mock.calls.slice(1).map(([, init]) => JSON.parse(init?.body as string).model))
    .toEqual(['qwen/qwen3.8-27b', 'qwen/qwen3.8-27b']);
  vi.useRealTimers();
});

it('uses the Groq error-body retry delay and caps it at twelve seconds', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('Cloudflare busy', { status: 503 }))
    .mockResolvedValueOnce(new Response('Rate limit. Please try again in 60.0s', { status: 429 }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      { status: 200 },
    ));
  vi.stubGlobal('fetch', fetchMock);

  const resultPromise = cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  await vi.advanceTimersByTimeAsync(12_500);
  const result = await resultPromise;
  expect(result).toEqual({ data: { ok: true }, model: 'qwen/qwen3.8-27b', provider: 'groq' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('salvages complete question rows when the model truncates the enclosing JSON', () => {
  expect(parseCloudflareResponse<{ questions: { id: string }[] }>({
    result: { response: '{"questions":[{"id":"q1"},{"id":"q2","text":"unfinished' },
  })).toEqual({ questions: [{ id: 'q1' }] });
});

it('falls back to Groq when Cloudflare returns an invalid JSON payload', async () => {
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ result: { response: 'not JSON' } }), { status: 200 }))
    .mockResolvedValueOnce(new Response(
      JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      { status: 200 },
    )));

  const result = await cloudflareWorkersAiJson<{ ok: boolean }>('system prompt', 'user prompt');
  expect(result).toEqual({ data: { ok: true }, model: 'qwen/qwen3.8-27b', provider: 'groq' });
});

it('throws a combined diagnostic only after Cloudflare and all Groq models fail', async () => {
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
        GROQ_API_KEY: 'test-groq-token',
      }[name]),
    },
  });
  const cloudflareErrors = [{ code: 4006, message: 'Daily neuron limit reached' }];
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ errors: cloudflareErrors }), { status: 429 }))
    .mockResolvedValueOnce(new Response('Groq 20b failed', { status: 503 }))
    .mockResolvedValueOnce(new Response('Groq 120b failed', { status: 503 }))
    .mockResolvedValueOnce(new Response('Groq 120b failed', { status: 503 })));

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt')).rejects.toMatchObject({
    name: 'CloudflareAndGroqError',
    cloudflare: { provider: 'Cloudflare Workers AI', message: expect.any(String), status: 429, errors: cloudflareErrors },
    groq: [
      { provider: 'Groq', message: expect.any(String), status: 503, model: 'qwen/qwen3.8-27b' },
      { provider: 'Groq', message: expect.any(String), status: 503, model: 'openai/gpt-oss-20b' },
      { provider: 'Groq', message: expect.any(String), status: 503, model: 'openai/gpt-oss-120b' },
    ],
  } satisfies Partial<CloudflareAndGroqError>);
});

it('rejects a swapped or malformed Account ID before making a request', async () => {
  vi.stubGlobal('Deno', {
    env: {
      get: (name: string) => ({
        Zscribe_paper_practice_ID: 'api-token-was-put-in-account-id',
        Zscribe_paper_practice_API: 'test-cloudflare-token',
      }[name]),
    },
  });
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);

  await expect(cloudflareWorkersAiJson('system prompt', 'user prompt'))
    .rejects.toThrow('Zscribe_paper_practice_ID must be your 32-character Cloudflare Account ID, not your API token');
  expect(fetchMock).not.toHaveBeenCalled();
});
