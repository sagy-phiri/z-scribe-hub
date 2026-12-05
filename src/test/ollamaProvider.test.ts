import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_LOCAL_URL,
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
import {
  DEFAULT_TEXT_PRIORITY,
  callWithFallback,
  mergeTextProviderPriority,
  configuredOllamaKeyNames,
} from '../../supabase/functions/_shared/ai-providers';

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

  it('replaces legacy Ollama Cloud settings with the local tunnel', async () => {
    env.SUPABASE_URL = 'https://project.supabase.co';
    env.SUPABASE_SERVICE_ROLE_KEY = 'server-only-key';
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([{
      ollama_mode: 'cloud',
      ollama_base_url: 'https://ollama.com',
      ollama_model: 'llama3.2:latest',
      ollama_temperature: 0.2,
    }]), { status: 200 })));

    await expect(getOllamaRuntimeConfig()).resolves.toMatchObject({
      mode: 'custom',
      baseUrl: DEFAULT_OLLAMA_LOCAL_URL,
    });
  });

  it('honors saved routing and appends every known text provider', () => {
    const priority = mergeTextProviderPriority(['groq', 'openai', 'groq']);

    expect(priority[0]).toBe('groq');
    expect(priority[1]).toBe('openai');
    expect(new Set(priority).size).toBe(priority.length);
    expect(priority).toEqual(expect.arrayContaining(DEFAULT_TEXT_PRIORITY));
    expect(priority).toEqual(expect.arrayContaining(['openai', 'nvidia', 'cohere', 'replicate_text']));
  });

  it('keeps workspace-credit AI last for student requests even when saved first', () => {
    const priority = mergeTextProviderPriority(['lovable', 'groq', 'cloudflare']);
    expect(priority[0]).toBe('groq');
    expect(priority.at(-1)).toBe('lovable');
    expect(priority).not.toContain('cloudflare');
  });

  it('includes every configured Ollama key after the student page preferred key', () => {
    env.OLLAMA_API_KEY = 'test-key-a';
    env.OLLAMA_API_KEY_2 = 'test-key-b';
    env.OLLAMA_API_KEY_3 = 'test-key-c';
    env.OLLAMA_API_KEY_5 = 'test-key-d';
    expect(configuredOllamaKeyNames('OLLAMA_API_KEY_3')).toEqual([
      'OLLAMA_API_KEY_3', 'OLLAMA_API_KEY', 'OLLAMA_API_KEY_2', 'OLLAMA_API_KEY_5',
    ]);
  });

  it('lets a student chat fall back from failed Groq to the external Gemini aliases', async () => {
    env.GROQ_API_KEY = 'test-groq-key';
    env.Germini_1 = 'test-gemini-key';
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes('api.groq.com')) return new Response('provider unavailable', { status: 503 });
      if (String(input).includes('generativelanguage.googleapis.com')) {
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Diffusion is movement from high to low concentration.' }] } }] }));
      }
      throw new Error('Unexpected provider');
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(callWithFallback([{ role: 'user', content: 'Explain diffusion' }], {
      functionName: 'ai-chat', enabledMap: new Map(), allowLovable: false, priority: ['groq', 'gemini'],
    })).resolves.toMatchObject({ provider: 'gemini', text: 'Diffusion is movement from high to low concentration.' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('loads live provider-status columns and falls back after the local tunnel is unavailable', async () => {
    env.SUPABASE_URL = 'https://project.supabase.co';
    env.SUPABASE_SERVICE_ROLE_KEY = 'server-only-key';
    env.GROQ_API_KEY = 'server-only-groq-key';
    let statusUrl = '';
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/rest/v1/ai_provider_status')) {
        statusUrl = url;
        return new Response(JSON.stringify([
          { provider: 'ollama', enabled: true },
          { provider: 'groq', enabled: true },
        ]), { status: 200 });
      }
      if (url.includes('/rest/v1/ai_settings') && url.includes('default_provider_priority')) {
        return new Response(JSON.stringify([{
          default_provider_priority: ['groq'],
          lovable_ai_fallback_enabled: true,
        }]), { status: 200 });
      }
      if (url.includes('/rest/v1/ai_settings')) {
        return new Response(JSON.stringify([{
          ollama_mode: 'custom',
          ollama_base_url: 'http://localhost:11434',
          ollama_model: DEFAULT_OLLAMA_MODEL,
          ollama_temperature: 0.2,
        }]), { status: 200 });
      }
      if (url === 'http://localhost:11434/api/chat') {
        return new Response('ERR_NGROK_3200', { status: 502 });
      }
      if (url === 'https://api.groq.com/openai/v1/chat/completions') {
        return new Response(JSON.stringify({
          choices: [{ message: { content: 'fallback response' } }],
        }), { status: 200 });
      }
      if (url.includes('/rest/v1/ai_model_health_logs') || url.includes('/rest/v1/rpc/record_provider_')) return new Response(null, { status: 204 });
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(callWithFallback([{ role: 'user', content: 'hello' }])).resolves.toMatchObject({
      text: 'fallback response',
      provider: 'groq',
    });
    expect(statusUrl).toContain('rate_limited,balance_issue');
    expect(statusUrl).not.toContain('billing_required');
    expect(statusUrl).not.toContain('model_unavailable');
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
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${DEFAULT_OLLAMA_BASE_URL}/api/chat`);
  });

  it('explains unavailable models, tunnel failures, and memory errors', () => {
    env.OLLAMA_MODEL = 'llama3.2:latest';
    expect(ollamaErrorMessage(404, '')).toContain("ollama pull llama3.2:latest");
    expect(ollamaErrorMessage(502, '')).toContain('ollama serve');
    expect(ollamaErrorMessage(500, 'failed to allocate buffer for kv cache')).toContain('smaller model');
    expect(ollamaErrorMessage(400, 'model does not support images')).toContain('vision-capable Ollama model');
  });
});
