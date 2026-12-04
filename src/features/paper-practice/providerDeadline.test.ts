import { afterEach, expect, it, vi } from 'vitest';
import { callWithFallback } from '../../../supabase/functions/_shared/ai-providers';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('moves to the next configured key after a 20-second stalled provider attempt', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', { env: { get: (name: string) => ({ GROQ_API_KEY: 'stalled', GROG1: 'working' }[name]) } });
  const fetchMock = vi.fn((_url: string, init: RequestInit) => {
    const key = new Headers(init.headers).get('authorization');
    if (key === 'Bearer working') return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }));
    return new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  });
  vi.stubGlobal('fetch', fetchMock);
  const result = callWithFallback([{ role: 'user', content: 'hi' }], { priority: ['groq'], enabledMap: new Map([['groq', true]]), allowLovable: false });
  await vi.advanceTimersByTimeAsync(20_000);
  await expect(result).resolves.toMatchObject({ text: 'ok', provider: 'groq' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
