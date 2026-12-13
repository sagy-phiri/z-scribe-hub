import "@testing-library/jest-dom";

function createMemoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: key => values.get(String(key)) ?? null,
    key: index => [...values.keys()][index] ?? null,
    removeItem: key => { values.delete(String(key)); },
    setItem: (key, value) => { values.set(String(key), String(value)); },
  };
}

let storage: Storage;
try {
  storage = window.localStorage ?? createMemoryStorage();
} catch {
  storage = createMemoryStorage();
}
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: storage,
});
Object.defineProperty(window, "localStorage", { configurable: true, value: storage });

// jsdom 20 predates the AbortSignal methods supported by the browser and Deno.
if (!AbortSignal.timeout) Object.defineProperty(AbortSignal, 'timeout', { value: (milliseconds: number) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), milliseconds);
  if (typeof timer === 'object' && 'unref' in timer) timer.unref();
  return controller.signal;
} });
if (!AbortSignal.any) Object.defineProperty(AbortSignal, 'any', { value: (signals: AbortSignal[]) => {
  const controller = new AbortController();
  const abort = (signal: AbortSignal) => {
    controller.abort(signal.reason);
    cleanups.forEach(cleanup => cleanup());
  };
  const cleanups: (() => void)[] = [];
  for (const signal of signals) {
    if (signal.aborted) { abort(signal); break; }
    const listener = () => abort(signal);
    signal.addEventListener('abort', listener, { once: true });
    cleanups.push(() => signal.removeEventListener('abort', listener));
  }
  return controller.signal;
} });

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
