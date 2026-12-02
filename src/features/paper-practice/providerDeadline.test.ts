import { afterEach, expect, it, vi } from 'vitest';
import { cloudflareWorkersAiJson } from '../../../supabase/functions/_shared/cloudflare-workers-ai';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('stops stalled provider rotation after the 45-second total deadline', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Deno', { env: { get: (name: string) => ({ Zscribe_paper_practice_ID: '0123456789abcdef0123456789abcdef', Zscribe_paper_practice_API: 'test', GROQ_API_KEY: 'test' }[name]) } });
  const fetchMock = vi.fn((_url: string, options: RequestInit) => new Promise<Response>((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  }));
  vi.stubGlobal('fetch', fetchMock);
  let settled = false;
  const result = cloudflareWorkersAiJson('Mark the supplied scheme', 'Question').catch(error => { settled = true; return error; });
  await vi.advanceTimersByTimeAsync(44_999);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toBeInstanceOf(Error);
  expect(settled).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});