import { gatewayText, GATEWAY_TEXT_MODEL } from "./gateway-text.ts";

type RuntimeEnv = typeof globalThis & { Deno?: { env?: { get?: (name: string) => string | undefined } }; process?: { env?: Record<string, string | undefined> } };
const envGet = (name: string) => { const runtime = globalThis as RuntimeEnv; return runtime.Deno?.env?.get ? runtime.Deno.env.get(name) : runtime.process?.env?.[name]; };

import { OLLAMA_TIMEOUT_MS, ollamaChat, ollamaModel, OllamaUnavailableError } from "./ollama.ts";

// Shared provider chain used by all Z-Scribe AI edge functions.
// Text: callWithFallback(...)
// Images: callImageWithFallback(...)
//
// IMPORTANT:
// - API keys are read from Edge Function secrets / environment variables only.
// - Never expose API keys in frontend or database.
// - Google Search Console key is NOT an AI model key, so it is not used here.
// - OseraAPIkey is not added as a provider because there is no known standard AI endpoint for it.

export type ChatMsg = {
  role: "system" | "user" | "assistant" | string;
  content: string;
  images?: string[];
};

export type ProviderResult = {
  text: string;
  provider: string;
  model: string;
};

export type ProviderKeyTestResult = {
  provider: string;
  secretName: string;
  status: "success" | "error" | "missing";
  latencyMs: number;
  httpStatus?: number;
  model?: string;
  output?: string;
  error?: string;
  checkedAt?: string;
};

type ProviderCallOptions = {
  maxTokens?: number;
  signal?: AbortSignal;
};

type TextProviderResponse = {
  text: string;
  model: string;
  httpStatus?: number;
};

export type ImageProviderResult = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
};

type TextProviderDefinition = {
  envKeys: string[];
  call?: (
    messages: ChatMsg[],
    key: string,
    options?: ProviderCallOptions,
  ) => Promise<TextProviderResponse>;
};

type ImageProviderDefinition = {
  envKeys: string[];
  call: (prompt: string, key: string) => Promise<{ base64: string; mimeType: string; model: string }>;
};

const REQUEST_TIMEOUT_MS = 20000;
const MAX_PROVIDER_CHAIN_MS = 145_000;
const IMAGE_REQUEST_TIMEOUT_MS = 90000;
const PROVIDER_KEY_TEST_TIMEOUT_MS = 15_000;
const PROVIDER_KEY_TEST_CONCURRENCY = 4;
const MAX_PROVIDER_KEY_TEST_DURATION_MS = 90_000;
const OLLAMA_KEY_NAMES = ["OLLAMA_API_KEY", "OLLAMA_API_KEY_1", "OLLAMA_API_KEY_2", "OLLAMA_API_KEY_3", "OLLAMA_API_KEY_4", "OLLAMA_API_KEY_5"];


async function withTimeout<T>(promise: Promise<T>, ms: number, providerName: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${providerName} timed out after ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function cleanMessages(messages: ChatMsg[]) {
  return messages
    .filter(
      (m) =>
        m &&
        typeof m.content === "string" &&
        m.content.trim().length > 0 &&
        ["system", "user", "assistant"].includes(m.role),
    )
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 8000),
      ...(m.images?.length ? { images: m.images } : {}),
    }));
}

function getKey(envKeys: string[]): string | null {
  for (const k of envKeys) {
    const v = envGet(k);
    if (v) return v;
  }

  return null;
}

async function callOpenAIStyle(opts: {
  providerName: string;
  url: string;
  key: string;
  model: string;
  messages: ChatMsg[];
  maxTokens?: number;
  signal?: AbortSignal;
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
}): Promise<TextProviderResponse> {
  const cleaned = cleanMessages(opts.messages);

  const res = await fetch(opts.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.key}`,
      ...(opts.extraHeaders || {}),
    },
    signal: opts.signal,
    body: JSON.stringify({
      model: opts.model,
      messages: cleaned.map(message => ({ role: message.role, content: message.images?.length ? [
        { type: "text", text: message.content },
        ...message.images.map(image => ({ type: "image_url", image_url: { url: image.startsWith("data:") ? image : `data:image/jpeg;base64,${image}` } })),
      ] : message.content })),
      temperature: 0.7,
      max_tokens: opts.maxTokens ?? 2200,
      ...(opts.extraBody || {}),
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw Object.assign(new Error(`${opts.providerName} ${res.status}: ${errorText.slice(0, 500)}`), { model: opts.model, httpStatus: res.status });
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? "";

  if (!text || !String(text).trim()) {
    throw new Error(`${opts.providerName} empty response`);
  }

  return {
    text: String(text),
    model: opts.model,
    httpStatus: res.status,
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

async function fetchImageUrlAsBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Could not fetch generated image ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  const mimeType = res.headers.get("content-type") || "image/png";
  const base64 = arrayBufferToBase64(await res.arrayBuffer());

  return { base64, mimeType };
}

export const PROVIDERS: Record<string, TextProviderDefinition> = {
  ollama: { envKeys: [] },

  groq: {
    envKeys: ["GROQ_API_KEY", "GROG1", "GROG2", "GROG3", "GROQ1", "GROQ2", "GROQ3", "GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        key: k,
        model: envGet("GROQ_MODEL") || "openai/gpt-oss-20b",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  gemini: {
    envKeys: [
      "GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "Gemini_API_Key", "Gemini_API_Key_2", "Gemini_API_Key_3",
      "Gemini_API_KEY", "Gemini_API_KEY_2", "Gemini_API_KEY_3", "Gemini_1", "Gemini_2", "Gemini_3",
      "Germini_API_KEY", "Germini_API_KEY_2", "Germini_API_KEY_3", "Germini_1", "Germini_2", "Germini_3",
      "GERMINI_API_KEY", "GERMINI_API_KEY_2", "GERMINI_API_KEY_3", "GOOGLE_API_KEY",
    ],
    call: async (messages, key, options): Promise<TextProviderResponse> => {
      const model = envGet("GEMINI_MODEL") || "gemini-3.5-flash-lite";
      const cleaned = cleanMessages(messages);

      const systemText = cleaned
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");

      const nonSystem = cleaned.filter((m) => m.role !== "system");

      const contents = nonSystem.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }, ...(m.images ?? []).map(image => {
          const data = /^data:([^;]+);base64,(.*)$/.exec(image);
          return { inlineData: { mimeType: data?.[1] ?? "image/jpeg", data: data?.[2] ?? image } };
        })],
      }));

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

      const res = await fetch(url, {
        method: "POST",
        signal: options?.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents,
          ...(systemText
            ? {
                systemInstruction: {
                  parts: [{ text: systemText }],
                },
              }
            : {}),
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: options?.maxTokens ?? 2200,
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 500)}`);
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") ?? "";

      if (!text || !text.trim()) {
        throw new Error("empty gemini response");
      }

      return { text, model, httpStatus: res.status };
    },
  },

  openrouter: {
    envKeys: ["OPENROUTER_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "openrouter",
        url: "https://openrouter.ai/api/v1/chat/completions",
        key: k,
        model: envGet("OPENROUTER_MODEL") || "openrouter/free",
        messages: m,
        extraHeaders: {
          "HTTP-Referer": "https://zscribe.app",
          "X-Title": "Z-Scribe",
        },
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  mistral: {
    envKeys: ["MISTRAL_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "mistral",
        url: "https://api.mistral.ai/v1/chat/completions",
        key: k,
        model: envGet("MISTRAL_MODEL") || "mistral-small-latest",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  deepseek: {
    envKeys: ["DEEPSEEK_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "deepseek",
        url: "https://api.deepseek.com/v1/chat/completions",
        key: k,
        model: envGet("DEEPSEEK_MODEL") || "deepseek-chat",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  openai: {
    envKeys: ["OPENAI_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "openai",
        url: "https://api.openai.com/v1/chat/completions",
        key: k,
        model: envGet("OPENAI_MODEL") || "gpt-4o-mini",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  qwen: {
    envKeys: ["QWEN_API_KEY", "DASHSCOPE_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "qwen",
        url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
        key: k,
        model: envGet("QWEN_MODEL") || "qwen-plus",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  together: {
    envKeys: ["TOGETHER_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "together",
        url: "https://api.together.xyz/v1/chat/completions",
        key: k,
        model: envGet("TOGETHER_MODEL") || "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  fireworks: {
    envKeys: ["FIREWORKS_API_KEY"],
    call: async (m, k, options) =>
      callOpenAIStyle({
        providerName: "fireworks",
        url: "https://api.fireworks.ai/inference/v1/chat/completions",
        key: k,
        model: envGet("FIREWORKS_MODEL") || await discoverFireworksModel(k, options?.signal),
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  cerebras: {
    envKeys: ["CEREBRAS_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "cerebras",
        url: "https://api.cerebras.ai/v1/chat/completions",
        key: k,
        model: envGet("CEREBRAS_MODEL") || "gpt-oss-120b",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  nvidia: {
    envKeys: ["NVIDIA_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "nvidia",
        url: "https://integrate.api.nvidia.com/v1/chat/completions",
        key: k,
        model: envGet("NVIDIA_MODEL") || "meta/llama-3.3-70b-instruct",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  cohere: {
    envKeys: ["COHERE_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "cohere",
        url: "https://api.cohere.ai/compatibility/v1/chat/completions",
        key: k,
        model: envGet("COHERE_MODEL") || "command-r-08-2024",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  huggingface: {
    envKeys: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "huggingface",
        url: "https://router.huggingface.co/v1/chat/completions",
        key: k,
        model: envGet("HUGGINGFACE_MODEL") || "Qwen/Qwen3-8B:fastest",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  replicate_text: {
    envKeys: ["REPLICATE_API_TOKEN"],
    call: async (messages, key, options): Promise<TextProviderResponse> => {
      const model = envGet("REPLICATE_TEXT_MODEL") || "meta/meta-llama-3-70b-instruct";

      if (!model) {
        throw new Error("REPLICATE_TEXT_MODEL is not set. Replicate text provider skipped.");
      }

      const prompt = cleanMessages(messages)
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join("\n\n");

      const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Prefer: "wait=60",
        },
        signal: options?.signal,
        body: JSON.stringify({
          input: {
            prompt,
            max_new_tokens: options?.maxTokens ?? 2200,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(`replicate_text ${res.status}: ${JSON.stringify(data).slice(0, 500)}`);
      }

      let output = data.output;

      if (Array.isArray(output)) output = output.join("");
      if (typeof output !== "string") output = JSON.stringify(output || "");

      if (!output.trim()) {
        throw new Error("replicate_text empty response");
      }

      return {
        text: output,
        model,
        httpStatus: res.status,
      };
    },
  },

  lovable: {
    envKeys: ["LOVABLE_API_KEY"],
    call: (messages, _key, options) => gatewayText(cleanMessages(messages), options?.maxTokens),
  },
};

export function getProviderTestTargets() {
  return Object.entries(PROVIDERS).flatMap(([provider, definition]) => {
    const keys = provider === "ollama" ? OLLAMA_KEY_NAMES : definition.envKeys;
    return keys.filter(secretName => Boolean(envGet(secretName)?.trim())).map(secretName => ({ provider, secretName }));
  });
}

export async function recordModelHealth(result: ProviderKeyTestResult, functionName: string) {
  const url = envGet("SUPABASE_URL");
  const key = envGet("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  try {
    const response = await fetch(`${url}/rest/v1/ai_model_health_logs`, {
      method: "POST", headers,
      body: JSON.stringify({ provider: result.provider, secret_name: result.secretName, model: result.model ?? "unknown",
        capability: "text", status: result.status, http_status: result.httpStatus ?? null,
        latency_ms: result.latencyMs, error: result.error ?? null, function_name: functionName,
        checked_at: result.checkedAt ?? new Date().toISOString() }),
    });
    if (!response.ok) console.warn(`[ai-health] Could not save model health HTTP ${response.status}`);
    // Diagnostics and ordinary requests update the same recovery/cooldown state.
    const success = result.status === "success";
    const error = result.error ?? "Provider request failed";
    const statusResponse = await fetch(`${url}/rest/v1/rpc/record_provider_${success ? "success" : "failure"}`, {
      method: "POST", headers,
      body: JSON.stringify(success ? { p_provider: result.provider } : {
        p_provider: result.provider, p_error: error,
        p_rate_limited: result.httpStatus === 429,
        p_balance_issue: result.httpStatus === 402 || /billing|balance|credits|quota.*exhausted/i.test(error),
      }),
    });
    if (!statusResponse.ok) console.warn(`[ai-health] Could not save provider status HTTP ${statusResponse.status}`);
  } catch { console.warn("[ai-health] Health storage unavailable"); }
}

function providerModel(name: string) {
  const defaults: Record<string, string> = { groq: "openai/gpt-oss-20b", gemini: "gemini-3.5-flash-lite",
    openrouter: "openrouter/free", mistral: "mistral-small-latest", deepseek: "deepseek-chat", openai: "gpt-4o-mini",
    cerebras: "gpt-oss-120b", cohere: "command-r-08-2024", nvidia: "meta/llama-3.3-70b-instruct",
    huggingface: "Qwen/Qwen3-8B:fastest", replicate_text: "meta/meta-llama-3-70b-instruct",
    fireworks: "account model discovery", lovable: GATEWAY_TEXT_MODEL, ollama: ollamaModel() };
  return name === "lovable" ? GATEWAY_TEXT_MODEL : envGet(`${name.toUpperCase()}_MODEL`) || defaults[name] || name;
}

function diagnosticError(error: unknown) {
  const values = getProviderTestTargets().map(target => envGet(target.secretName) ?? "").filter(Boolean);
  const detail = redactDiagnosticText(error instanceof Error ? error.message : String(error), values);
  return detail.replace(/([?&]key=)[^&\s]+/gi, "$1[redacted]").slice(0, 800);
}

export async function testConfiguredTextProviderKeys(prompt: string, selection?: { provider: string; secretName: string }): Promise<ProviderKeyTestResult[]> {
  const targets = getProviderTestTargets().filter(target => !selection || (target.provider === selection.provider && target.secretName === selection.secretName));
  if (!targets.length) return [{ provider: selection?.provider ?? "none", secretName: selection?.secretName ?? "AI provider secrets", status: "missing", latencyMs: 0, error: "No supported text-provider API keys are configured." }];
  const results: ProviderKeyTestResult[] = [];
  // The UI submits one key per request, so even many keys cannot time out the whole report.
  for (const target of targets) {
    const definition = PROVIDERS[target.provider];
    const key = envGet(target.secretName);
    if (!key) continue;
    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutId = target.provider === "lovable" ? undefined : setTimeout(() => controller.abort(), PROVIDER_KEY_TEST_TIMEOUT_MS);
    let result: ProviderKeyTestResult;
    try {
      const response = target.provider === "ollama"
        ? await ollamaChat([{ role: "user", content: prompt }], { apiKeyEnv: target.secretName, maxTokens: ["openrouter", "groq", "nvidia", "huggingface"].includes(target.provider) ? 512 : 32, signal: controller.signal, timeoutMs: PROVIDER_KEY_TEST_TIMEOUT_MS })
        : await definition.call?.([{ role: "user", content: prompt }], key, { maxTokens: ["openrouter", "groq", "nvidia", "huggingface"].includes(target.provider) ? 512 : 32, signal: controller.signal });
      if (!response) throw new Error("Provider is not implemented.");
      result = { ...target, status: "success", latencyMs: Date.now() - startedAt, httpStatus: "httpStatus" in response ? response.httpStatus : 200, model: response.model, output: redactDiagnosticText(response.text, getProviderTestTargets().map(t => envGet(t.secretName) ?? "").filter(Boolean)) };
    } catch (error) {
      const detail = diagnosticError(error);
      const http = detail.match(/\b(\d{3})\b/);
      result = { ...target, status: "error", latencyMs: Date.now() - startedAt, model: providerModel(target.provider), ...(http ? { httpStatus: Number(http[1]) } : {}), error: controller.signal.aborted ? "Provider did not respond within 15 seconds." : detail };
    } finally { if (timeoutId !== undefined) clearTimeout(timeoutId); }
    result.checkedAt = new Date().toISOString();
    await recordModelHealth(result, "test-providers");
    results.push(result);
  }
  return results;
}

let fireworksModelCache: { model: string; expiresAt: number } | undefined;
async function discoverFireworksModel(key: string, signal?: AbortSignal): Promise<string> {
  if (fireworksModelCache && fireworksModelCache.expiresAt > Date.now()) return fireworksModelCache.model;
  const response = await fetch("https://api.fireworks.ai/inference/v1/models", { headers: { Authorization: `Bearer ${key}` }, signal });
  if (!response.ok) throw new Error(`fireworks ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const payload = await response.json();
  const ids = (Array.isArray(payload.data) ? payload.data : []).flatMap((row: { id?: string; supports_chat?: boolean }) => typeof row.id === "string" && row.supports_chat !== false ? [row.id] : []);
  const model = ids.find((id: string) => /llama-v3p3-70b-instruct$/.test(id)) || ids.find((id: string) => /instruct|gpt-oss|deepseek.*v3|qwen/i.test(id));
  if (!model) throw new Error("Fireworks has no accessible chat model; deploy a model or set FIREWORKS_MODEL.");
  fireworksModelCache = { model, expiresAt: Date.now() + 300_000 };
  return model;
}

function redactDiagnosticText(value: string, secrets: string[]): string {
  return secrets.reduce((text, secret) => text.split(secret).join("[redacted]"), value);
}

export const IMAGE_PROVIDERS: Record<string, ImageProviderDefinition> = {
  openai: {
    envKeys: ["OPENAI_API_KEY"],
    call: async (prompt, key) => {
      const model = envGet("OPENAI_IMAGE_MODEL") || "gpt-image-1";
      const size = envGet("OPENAI_IMAGE_SIZE") || "1024x1024";

      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          size,
          n: 1,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(`openai image ${res.status}: ${JSON.stringify(data).slice(0, 700)}`);
      }

      const b64 = data?.data?.[0]?.b64_json;

      if (b64) {
        return {
          base64: b64,
          mimeType: "image/png",
          model,
        };
      }

      const imageUrl = data?.data?.[0]?.url;

      if (imageUrl) {
        const fetched = await fetchImageUrlAsBase64(imageUrl);

        return {
          ...fetched,
          model,
        };
      }

      throw new Error("openai image returned no image data");
    },
  },

  gemini: {
    envKeys: ["GEMINI_API_KEY", "Gemini_API_Key", "Germini_API_KEY", "GOOGLE_API_KEY"],
    call: async (prompt, key) => {
      const model = envGet("GEMINI_IMAGE_MODEL") || "gemini-2.5-flash-image-preview";

      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
          },
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(`gemini image ${res.status}: ${JSON.stringify(data).slice(0, 700)}`);
      }

      const parts = data?.candidates?.[0]?.content?.parts || [];

      for (const part of parts) {
        const inlineData = part?.inlineData || part?.inline_data;

        if (inlineData?.data) {
          return {
            base64: inlineData.data,
            mimeType: inlineData.mimeType || inlineData.mime_type || "image/png",
            model,
          };
        }
      }

      throw new Error("gemini image returned no image data");
    },
  },

  replicate: {
    envKeys: ["REPLICATE_API_TOKEN"],
    call: async (prompt, key) => {
      const model = envGet("REPLICATE_IMAGE_MODEL") || "black-forest-labs/flux-schnell";

      const createPrediction = async () => {
        const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Prefer: "wait=60",
          },
          body: JSON.stringify({
            input: {
              prompt,
              go_fast: true,
              num_outputs: 1,
              aspect_ratio: envGet("REPLICATE_IMAGE_ASPECT_RATIO") || "1:1",
              output_format: "png",
              output_quality: 90,
            },
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(`replicate image ${res.status}: ${JSON.stringify(data).slice(0, 700)}`);
        }

        return data;
      };

      let prediction = await createPrediction();

      for (let i = 0; i < 12; i++) {
        if (prediction.status === "succeeded") break;

        if (prediction.status === "failed" || prediction.status === "canceled") {
          throw new Error(`replicate image failed: ${JSON.stringify(prediction).slice(0, 700)}`);
        }

        if (!prediction?.urls?.get) break;

        await new Promise((resolve) => setTimeout(resolve, 2500));

        const pollRes = await fetch(prediction.urls.get, {
          headers: {
            Authorization: `Bearer ${key}`,
          },
        });

        prediction = await pollRes.json().catch(() => prediction);
      }

      const output = prediction.output;
      const imageUrl = Array.isArray(output) ? output[0] : output;

      if (!imageUrl || typeof imageUrl !== "string") {
        throw new Error(`replicate image returned no usable output: ${JSON.stringify(prediction).slice(0, 700)}`);
      }

      const fetched = await fetchImageUrlAsBase64(imageUrl);

      return {
        ...fetched,
        model,
      };
    },
  },

  together: {
    envKeys: ["TOGETHER_API_KEY"],
    call: async (prompt, key) => {
      const model = envGet("TOGETHER_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell-Free";

      const res = await fetch("https://api.together.xyz/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          width: Number(envGet("TOGETHER_IMAGE_WIDTH") || 1024),
          height: Number(envGet("TOGETHER_IMAGE_HEIGHT") || 1024),
          steps: Number(envGet("TOGETHER_IMAGE_STEPS") || 4),
          n: 1,
          response_format: "base64",
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(`together image ${res.status}: ${JSON.stringify(data).slice(0, 700)}`);
      }

      const b64 = data?.data?.[0]?.b64_json || data?.data?.[0]?.base64;

      if (b64) {
        return {
          base64: b64,
          mimeType: "image/png",
          model,
        };
      }

      const imageUrl = data?.data?.[0]?.url;

      if (imageUrl) {
        const fetched = await fetchImageUrlAsBase64(imageUrl);

        return {
          ...fetched,
          model,
        };
      }

      throw new Error("together image returned no image data");
    },
  },

  huggingface: {
    envKeys: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    call: async (prompt, key) => {
      const model = envGet("HUGGINGFACE_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell";

      const res = await fetch(`https://router.huggingface.co/hf-inference/models/${model}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: prompt,
          options: {
            wait_for_model: true,
          },
        }),
      });

      const contentType = res.headers.get("content-type") || "";

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`huggingface image ${res.status}: ${errorText.slice(0, 700)}`);
      }

      if (contentType.includes("application/json")) {
        const data = await res.json().catch(() => ({}));

        if (data?.error) {
          throw new Error(`huggingface image error: ${String(data.error).slice(0, 700)}`);
        }

        throw new Error(`huggingface image returned JSON instead of image: ${JSON.stringify(data).slice(0, 700)}`);
      }

      const base64 = arrayBufferToBase64(await res.arrayBuffer());

      return {
        base64,
        mimeType: contentType || "image/png",
        model,
      };
    },
  },

  lovable: {
    envKeys: ["LOVABLE_API_KEY"],
    call: async (prompt, key) => {
      const model = envGet("LOVABLE_IMAGE_MODEL") || "google/gemini-2.5-flash-image";

      const res = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          size: envGet("LOVABLE_IMAGE_SIZE") || "1024x1024",
          n: 1,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(`lovable image ${res.status}: ${JSON.stringify(data).slice(0, 700)}`);
      }

      const b64 = data?.data?.[0]?.b64_json || data?.data?.[0]?.base64;

      if (b64) {
        return {
          base64: b64,
          mimeType: "image/png",
          model,
        };
      }

      const imageUrl = data?.data?.[0]?.url;

      if (imageUrl) {
        const fetched = await fetchImageUrlAsBase64(imageUrl);

        return {
          ...fetched,
          model,
        };
      }

      throw new Error("lovable image returned no image data");
    },
  },
};

export const DEFAULT_TEXT_PRIORITY = [
  "groq",
  "gemini",
  "openrouter",
  "mistral",
  "deepseek",
  "qwen",
  "together",
  "fireworks",
  "cerebras",
  "huggingface",
  "openai",
  "nvidia",
  "cohere",
  "replicate_text",
  "ollama",
  "lovable",
];

export function mergeTextProviderPriority(configuredPriority: string[] = []): string[] {
  const priority = [...new Set([...configuredPriority, ...DEFAULT_TEXT_PRIORITY])].filter(name => Boolean(PROVIDERS[name]));
  // Student requests exhaust independent keys before the workspace-credit route,
  // even if an older saved configuration placed Lovable first.
  return [...priority.filter(name => name !== "lovable"), "lovable"];
}

export function configuredOllamaKeyNames(preferredKey?: string): string[] {
  const configured = [...new Set([...(preferredKey ? [preferredKey] : []), ...OLLAMA_KEY_NAMES])]
    .filter(name => Boolean(envGet(name)?.trim()));
  // A self-hosted Ollama server can work without a key.
  return configured.length ? configured : [preferredKey || "OLLAMA_API_KEY"];
}

const ROUTING_CACHE_MS = 3000;
let routingCache: { expiresAt: number; value: { priority: string[]; allowLovable: boolean; enabledMap: Map<string, boolean> } } | undefined;

export const DEFAULT_IMAGE_PRIORITY = ["openai", "gemini", "replicate", "together", "huggingface", "lovable"];

// Text generation uses the saved provider order, with Ollama first by default.
export const LOCAL_TEXT_PROVIDER = "ollama";
export const LOCAL_IMAGE_PROVIDERS: string[] = [];
export const DEFAULT_PRIORITY = DEFAULT_TEXT_PRIORITY;

export const FRIENDLY_CREDITS_MESSAGE =
  "AI help is temporarily paused. Z-Scribe still works — keep using saved summaries, practice questions and progress tracking.";

export const AI_OFFLINE_MESSAGE =
  "All enabled AI providers are unavailable right now. Check the configured server and provider secrets, then try again.";

async function loadProviderRouting() {
  if (routingCache && routingCache.expiresAt > Date.now()) return routingCache.value;
  const supabaseUrl = envGet("SUPABASE_URL");
  const serviceKey = envGet("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return { priority: DEFAULT_TEXT_PRIORITY, allowLovable: true, enabledMap: new Map<string, boolean>() };
  }

  const base = supabaseUrl.replace(/\/+$/, "");
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort("routing-settings-timeout"), 5000);
  let settingsResponse: Response;
  let statusResponse: Response;
  try {
    [settingsResponse, statusResponse] = await Promise.all([
      fetch(`${base}/rest/v1/ai_settings?id=eq.1&select=default_provider_priority,lovable_ai_fallback_enabled`, { headers, signal: controller.signal }),
      fetch(`${base}/rest/v1/ai_provider_status?select=provider,enabled,cooldown_until,rate_limited,balance_issue`, { headers, signal: controller.signal }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
  if (!settingsResponse.ok || !statusResponse.ok) {
    throw new Error("Could not load the shared AI provider routing settings.");
  }

  const [settingsRows, statusRows] = await Promise.all([settingsResponse.json(), statusResponse.json()]);
  const settings = Array.isArray(settingsRows) ? settingsRows[0] : null;
  const now = Date.now();
  const enabledMap = new Map<string, boolean>();
  for (const row of Array.isArray(statusRows) ? statusRows : []) {
    const coolingDown = row.cooldown_until && new Date(row.cooldown_until).getTime() > now;
    enabledMap.set(
      String(row.provider),
      Boolean(row.enabled) && !coolingDown,
    );
  }
  const configuredPriority = Array.isArray(settings?.default_provider_priority)
    ? settings.default_provider_priority.filter((value: unknown): value is string => typeof value === "string")
    : DEFAULT_TEXT_PRIORITY;
  const value = {
    priority: mergeTextProviderPriority(configuredPriority),
    allowLovable: settings?.lovable_ai_fallback_enabled !== false,
    enabledMap,
  };
  routingCache = { expiresAt: Date.now() + ROUTING_CACHE_MS, value };
  return value;
}

export function safeJSON<T = any>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function callWithFallback(
  messages: ChatMsg[],
  opts: {
    priority?: string[];
    allowLovable?: boolean;
    enabledMap?: Map<string, boolean>;
    recordStatus?: (provider: string, success: boolean, error?: string) => void;
    functionName?: string;
    userId?: string;
    temperature?: number;
    maxTokens?: number;
    model?: string;
    json?: boolean;
    apiKeyEnv?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ProviderResult> {
  const routing = opts.priority?.length && opts.enabledMap && opts.allowLovable !== undefined
    ? { priority: opts.priority, enabledMap: opts.enabledMap, allowLovable: opts.allowLovable }
    : await loadProviderRouting();
  const priority = mergeTextProviderPriority(opts.priority?.length ? opts.priority : routing.priority);
  const enabledMap = opts.enabledMap ?? routing.enabledMap;
  const allowLovable = opts.allowLovable ?? routing.allowLovable;
  const errors: Record<string, string> = {};
  const configured = new Set(getConfiguredTextProviderNames());
  const chainStartedAt = Date.now();

  for (const name of priority) {
    const remainingMs = MAX_PROVIDER_CHAIN_MS - (Date.now() - chainStartedAt);
    if (remainingMs <= 0) break;
    if (name === "lovable" && !allowLovable) continue;
    if (enabledMap.get(name) === false) continue;
    if (messages.some(message => message.images?.length) && !["ollama", "gemini", "openai", "lovable"].includes(name)) continue;

    const provider = PROVIDERS[name];
    if (!provider) continue;
    if (name !== "ollama" && !configured.has(name)) {
      errors[name] = "not configured";
      continue;
    }
    const keyNames = name === "ollama" ? configuredOllamaKeyNames(opts.apiKeyEnv) : provider.envKeys.filter(k => Boolean(envGet(k)?.trim()));
    
    for (const secretName of keyNames) {
      if (opts.signal?.aborted) throw new Error("AI request was cancelled.");
      const left = MAX_PROVIDER_CHAIN_MS - (Date.now() - chainStartedAt);
      if (left <= 0) break;
      const startedAt = Date.now();
      const controller = new AbortController();
      const signal = opts.signal ? AbortSignal.any([opts.signal, controller.signal]) : controller.signal;
      const timer = name === "lovable" ? undefined : setTimeout(() => controller.abort(), Math.min(REQUEST_TIMEOUT_MS, left));
      try {
        const out = name === "ollama"
          ? await ollamaChat(messages, { model: opts.model, temperature: opts.temperature, maxTokens: opts.maxTokens, json: opts.json, apiKeyEnv: secretName, signal, timeoutMs: Math.min(REQUEST_TIMEOUT_MS, left) })
          : await provider.call?.(messages, envGet(secretName) || "", { maxTokens: opts.maxTokens, signal });
        if (!out) throw new Error("Provider is not implemented.");
        if (opts.json && safeJSON(out.text) === null) throw new Error(`${name} returned invalid JSON.`);
        await recordModelHealth({ provider: name, secretName, status: "success", model: out.model, latencyMs: Date.now() - startedAt, httpStatus: 200 }, opts.functionName ?? "shared-router");
        opts.recordStatus?.(name, true);
        console.info(`[ai] provider ok fn=${opts.functionName ?? "-"} provider=${name} model=${out.model}`);
        return { text: out.text, provider: name, model: out.model };
      } catch (error) {
        const message = diagnosticError(error);
        const http = message.match(/\b(\d{3})\b/);
        errors[name] = message;
        const failedModel = error && typeof error === "object" && "model" in error && typeof error.model === "string" ? error.model : providerModel(name);
        await recordModelHealth({ provider: name, secretName, status: "error", model: failedModel, latencyMs: Date.now() - startedAt, ...(http ? { httpStatus: Number(http[1]) } : {}), error: message }, opts.functionName ?? "shared-router");
        console.warn(`[ai] provider failed fn=${opts.functionName ?? "-"} provider=${name} model=${providerModel(name)}: ${message}`);
        if (opts.signal?.aborted) throw error;
      } finally { if (timer !== undefined) clearTimeout(timer); }
    }
    opts.recordStatus?.(name, false, errors[name]);
  }

  const hasKeyedProvider = [...configured].some((name) => name !== "ollama");
  const err = new Error(
    !hasKeyedProvider
      ? "No fallback AI provider API keys are configured in the Edge Function secrets."
      : `${AI_OFFLINE_MESSAGE} ${JSON.stringify(errors)}`,
  ) as Error & { code?: string; providerErrors?: Record<string, string> };
  err.code = "AI_PROVIDER_UNAVAILABLE";
  err.providerErrors = errors;
  throw err;
}

export function getConfiguredTextProviderNames(): string[] {
  return Object.entries(PROVIDERS)
    .filter(([name, provider]) => name === "ollama" || Boolean(getKey(provider.envKeys)))
    .map(([name]) => name);
}

export async function callJsonWithFallback<T = any>(
  systemPrompt: string,
  userPrompt: string,
  opts: {
    functionName?: string;
    userId?: string;
    priority?: string[];
    enabledMap?: Map<string, boolean>;
    allowLovable?: boolean;
    model?: string;
    apiKeyEnv?: string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
    recordStatus?: (provider: string, success: boolean, error?: string) => void;
  } = {},
): Promise<T> {
  const result = await callJsonResultWithFallback<T>(systemPrompt, userPrompt, opts);
  return result.data;
}

export async function callJsonResultWithFallback<T = any>(
  systemPrompt: string,
  userPrompt: string,
  opts: {
    functionName?: string;
    userId?: string;
    priority?: string[];
    enabledMap?: Map<string, boolean>;
    allowLovable?: boolean;
    model?: string;
    apiKeyEnv?: string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
    images?: string[];
    imageMimeType?: string;
    recordStatus?: (provider: string, success: boolean, error?: string) => void;
  } = {},
): Promise<{ data: T; provider: string; model: string }> {
  const out = await callWithFallback(
    [
      {
        role: "system",
        content: `${systemPrompt}

IMPORTANT:
Reply with VALID JSON ONLY.
No markdown fences.
No commentary.
No explanation outside JSON.`,
      },
      { role: "user", content: userPrompt, ...(opts.images?.length ? { images: opts.images.map(image => `data:${opts.imageMimeType ?? "image/jpeg"};base64,${image}`) } : {}) },
    ],
    { ...opts, json: true },
  );

  const parsed = safeJSON<T>(out.text);
  if (parsed === null) throw new Error("Invalid JSON response from AI");
  return { data: parsed, provider: out.provider, model: out.model };
}

/**
 * Image generation is unavailable: it required cloud providers which are now
 * removed. Ollama text models cannot produce images.
 */
export async function callImageWithFallback(_prompt: string): Promise<ImageProviderResult> {
  const err = new Error(
    "AI image generation is disabled — only the local Ollama text model is enabled.",
  ) as Error & { code?: string };
  err.code = "AI_IMAGE_DISABLED";
  throw err;
}

export function creditsExhaustedResponse(corsHeaders: Record<string, string>) {
  return new Response(
    JSON.stringify({ error: AI_OFFLINE_MESSAGE, code: "AI_PROVIDER_UNAVAILABLE" }),
    { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

export function isCreditsExhaustedError(e: unknown): boolean {
  if (e instanceof OllamaUnavailableError) return true;
  const code = e && typeof e === "object" ? (e as any).code : undefined;
  return code === "AI_CREDITS_EXHAUSTED" || code === "AI_PROVIDER_UNAVAILABLE";
}

export { ollamaModel };
