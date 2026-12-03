import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_MODEL,
  OLLAMA_TIMEOUT_MS,
  chatEndpoint,
  getOllamaRuntimeConfig,
  ollamaBaseUrl,
  ollamaChat,
  ollamaErrorMessage,
  ollamaHeaders,
  ollamaModel,
  ollamaNumCtx,
  ollamaTimeoutMs,
} from '../../supabase/functions/_shared/ollama';
import { callWithFallback } from '../../supabase/functions/_shared/ai-providers';

describe('shared Ollama provider', () => {
  let env: Record<string, string>;

  beforeEach(() => {
    env = {};
    vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the self-hosted defaults and strips trailing slashes', () => {
    expect(ollamaBaseUrl()).toBe(DEFAULT_OLLAMA_BASE_URL);
    expect(ollamaModel()).toBe(DEFAULT_OLLAMA_MODEL);
    expect(chatEndpoint()).toBe(`${DEFAULT_OLLAMA_BASE_URL}/api/chat`);

    env.OLLAMA_BASE_URL = 'https://local-tunnel.ngrok-free.dev///';
    env.OLLAMA_MODEL = 'qwen2.5:3b';
    expect(ollamaBaseUrl()).toBe('https://local-tunnel.ngrok-free.dev');
    expect(ollamaModel()).toBe('qwen2.5:3b');
  });

  it('sends ngrok and JSON headers without requiring a local API key', () => {
    env.OLLAMA_BASE_URL = 'https://local-tunnel.ngrok-free.dev';

    expect(ollamaHeaders()).toEqual({
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    });
  });

  it('adds auth for Ollama Cloud only when configured and honors explicit keys', () => {
    env.OLLAMA_BASE_URL = 'https://ollama.com';
    expect(() => ollamaHeaders()).toThrow('OLLAMA_API_KEY is required');

    env.OLLAMA_API_KEY = 'cloud-key';
    expect(ollamaHeaders().Authorization).toBe('Bearer cloud-key');

    env.OLLAMA_BASE_URL = 'http://localhost:11434';
    env.FEATURE_KEY = 'feature-key';
    expect(ollamaHeaders('FEATURE_KEY').Authorization).toBe('Bearer feature-key');
  });

  it('uses bounded context, low temperature, and a 120-second minimum timeout', async () => {
    env.OLLAMA_BASE_URL = 'http://localhost:11434';
    env.OLLAMA_NUM_CTX = '16000';
    env.OLLAMA_TIMEOUT_MS = '1000';
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      message: { content: 'ok' },
      done: true,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(ollamaChat([{
      role: 'user',
      content: 'hello',
      images: ['encoded-image'],
    }])).resolves.toMatchObject({ text: 'ok', model: DEFAULT_OLLAMA_MODEL });
    expect(ollamaNumCtx()).toBe(4096);
    expect(ollamaTimeoutMs()).toBe(OLLAMA_TIMEOUT_MS);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:11434/api/chat');
    expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');
    const body = JSON.parse(String(init?.body));
    expect(body.options).toMatchObject({ num_ctx: 4096, temperature: 0.2 });
    expect(body.messages[0].images).toEqual(['encoded-image']);
  });

  it('loads the saved server mode, URL, model, and temperature from AI settings', async () => {
    env.SUPABASE_URL = 'https://project.supabase.co';
    env.SUPABASE_SERVICE_ROLE_KEY = 'server-only-key';
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([{
      ollama_mode: 'custom',
      ollama_base_url: 'https://my-tunnel.ngrok-free.dev///',
      ollama_model: 'qwen2.5:3b',
      ollama_temperature: 0.6,
    }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getOllamaRuntimeConfig()).resolves.toMatchObject({
      mode: 'custom',
      baseUrl: 'https://my-tunnel.ngrok-free.dev',
      model: 'qwen2.5:3b',
      temperature: 0.6,
    });
    expect(fetchMock.mock.calls[0][0]).toContain('/rest/v1/ai_settings?id=eq.1');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('authorization')).toBe('Bearer server-only-key');
  });

  it('falls back to the next enabled provider when Ollama is unavailable', async () => {
    env.OLLAMA_BASE_URL = 'http://localhost:11434';
    env.GROQ_API_KEY = 'server-only-groq-key';
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('ERR_NGROK_3200', { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: 'fallback response' } }],
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(callWithFallback([{ role: 'user', content: 'hello' }], {
      priority: ['ollama', 'groq'],
      enabledMap: new Map([['ollama', true], ['groq', true]]),
      allowLovable: true,
    })).resolves.toMatchObject({
      text: 'fallback response',
      provider: 'groq',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('skips fallback providers whose server-side API secrets are missing', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    await expect(callWithFallback([{ role: 'user', content: 'hello' }], {
      priority: ['gemini', 'groq'],
      enabledMap: new Map([['gemini', true], ['groq', true]]),
      allowLovable: true,
    })).rejects.toThrow('No fallback AI provider API keys are configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('explains unavailable models, tunnel failures, and memory errors', () => {
    env.OLLAMA_MODEL = 'llama3.2:latest';
    expect(ollamaErrorMessage(404, '')).toContain("ollama pull llama3.2:latest");
    expect(ollamaErrorMessage(502, '')).toContain('ollama serve');
    expect(ollamaErrorMessage(500, 'failed to allocate buffer for kv cache')).toContain('smaller model');
    expect(ollamaErrorMessage(400, 'model does not support images')).toContain('vision-capable Ollama model');
  });
});
