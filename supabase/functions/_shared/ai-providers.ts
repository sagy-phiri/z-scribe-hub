/// <reference lib="deno.ns" />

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
const CLOUDFLARE_TEXT_CREDENTIALS = [{
  accountName: "Zscribe_paper_practice_ID",
  tokenName: "Zscribe_paper_practice_API",
  model: "@cf/meta/llama-3.1-8b-instruct",
}];

async function withTimeout<T>(promise: Promise<T>, ms: number, providerName: string): Promise<T> {
  let timeoutId: number | undefined;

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
    }));
}

function getKey(envKeys: string[]): string | null {
  for (const k of envKeys) {
    const v = Deno.env.get(k);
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
      messages: cleaned,
      temperature: 0.7,
      max_tokens: opts.maxTokens ?? 2200,
      ...(opts.extraBody || {}),
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`${opts.providerName} ${res.status}: ${errorText.slice(0, 500)}`);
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
        model: Deno.env.get("GROQ_MODEL") || "llama-3.1-8b-instant",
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
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.0-flash-lite";
      const cleaned = cleanMessages(messages);

      const systemText = cleaned
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");

      const nonSystem = cleaned.filter((m) => m.role !== "system");

      const contents = nonSystem.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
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
        model: Deno.env.get("OPENROUTER_MODEL") || "meta-llama/llama-3.1-8b-instruct:free",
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
        model: Deno.env.get("MISTRAL_MODEL") || "mistral-small-latest",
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
        model: Deno.env.get("DEEPSEEK_MODEL") || "deepseek-chat",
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
        model: Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini",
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
        model: Deno.env.get("QWEN_MODEL") || "qwen-plus",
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
        model: Deno.env.get("TOGETHER_MODEL") || "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  fireworks: {
    envKeys: ["FIREWORKS_API_KEY"],
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "fireworks",
        url: "https://api.fireworks.ai/inference/v1/chat/completions",
        key: k,
        model: Deno.env.get("FIREWORKS_MODEL") || "accounts/fireworks/models/llama-v3p1-8b-instruct",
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
        model: Deno.env.get("CEREBRAS_MODEL") || "llama3.1-8b",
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
        model: Deno.env.get("NVIDIA_MODEL") || "meta/llama-3.1-8b-instruct",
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
        model: Deno.env.get("COHERE_MODEL") || "command-r",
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
        model: Deno.env.get("HUGGINGFACE_MODEL") || "meta-llama/Llama-3.1-8B-Instruct:novita",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },

  replicate_text: {
    envKeys: ["REPLICATE_API_TOKEN"],
    call: async (messages, key, options): Promise<TextProviderResponse> => {
      const model = Deno.env.get("REPLICATE_TEXT_MODEL");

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
    call: (m, k, options) =>
      callOpenAIStyle({
        providerName: "lovable",
        url: "https://ai.gateway.lovable.dev/v1/chat/completions",
        key: k,
        model: Deno.env.get("LOVABLE_MODEL") || "google/gemini-2.5-flash-lite",
        messages: m,
        maxTokens: options?.maxTokens,
        signal: options?.signal,
      }),
  },
};

export async function testConfiguredTextProviderKeys(prompt: string): Promise<ProviderKeyTestResult[]> {
  const targets = Object.entries(PROVIDERS).flatMap(([provider, definition]) => {
    if (provider === "ollama" || !definition.call) return [];
    return definition.envKeys.flatMap((secretName) => {
      const key = Deno.env.get(secretName)?.trim();
      return key ? [{ provider, secretName, key, call: definition.call! }] : [];
    });
  });

  for (const credential of CLOUDFLARE_TEXT_CREDENTIALS) {
    const accountId = Deno.env.get(credential.accountName)?.trim();
    const token = Deno.env.get(credential.tokenName)?.trim();
    if (!accountId || !token) continue;
    targets.push({
      provider: "cloudflare-workers-ai",
      secretName: `${credential.tokenName} (account ${credential.accountName})`,
      key: token,
      call: async (_messages, _key, options) => {
        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${credential.model}`,
          {
            method: "POST",
            signal: options?.signal,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: [{ role: "user", content: prompt }],
              max_tokens: options?.maxTokens ?? 32,
              temperature: 0.2,
            }),
          },
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(`cloudflare-workers-ai ${response.status}: ${JSON.stringify(body).slice(0, 500)}`);
        }
        const text = body?.result?.response;
        if (typeof text !== "string" || !text.trim()) {
          throw new Error("cloudflare-workers-ai returned an empty response");
        }
        return { text, model: credential.model, httpStatus: response.status };
      },
    });
  }

  for (const secretName of OLLAMA_KEY_NAMES) {
    const key = Deno.env.get(secretName)?.trim();
    if (!key) continue;
    targets.push({
      provider: "ollama",
      secretName,
      key,
      call: async (messages, _key, options) => {
        const result = await ollamaChat(messages, {
          apiKeyEnv: secretName,
          maxTokens: options?.maxTokens,
          signal: options?.signal,
          timeoutMs: OLLAMA_TIMEOUT_MS,
        });
        return { text: result.text, model: result.model, httpStatus: 200 };
      },
    });
  }

  if (!targets.length) {
    return [{
      provider: "none",
      secretName: "AI provider secrets",
      status: "missing",
      latencyMs: 0,
      error: "No supported text-provider API keys are configured.",
    }];
  }

  const configuredSecrets = [
    ...targets.map(({ key }) => key),
    ...CLOUDFLARE_TEXT_CREDENTIALS.map(({ accountName }) => Deno.env.get(accountName) ?? ""),
  ].filter((value) => value.length > 3);
  const results = new Array<ProviderKeyTestResult>(targets.length);
  const deadline = Date.now() + MAX_PROVIDER_KEY_TEST_DURATION_MS;
  let nextTarget = 0;

  const worker = async () => {
    while (true) {
      const index = nextTarget++;
      const target = targets[index];
      if (!target) return;

      const startedAt = Date.now();
      const remainingMs = deadline - startedAt;
      if (remainingMs <= 0) {
        results[index] = {
          provider: target.provider,
          secretName: target.secretName,
          status: "error",
          latencyMs: 0,
          error: "Skipped because the 90-second total diagnostic time limit was reached.",
        };
        continue;
      }
      const controller = new AbortController();
      const timeout = Math.min(
        target.provider === "ollama" ? OLLAMA_TIMEOUT_MS : PROVIDER_KEY_TEST_TIMEOUT_MS,
        remainingMs,
      );
      const timeoutId = setTimeout(() => controller.abort("provider-key-test-timeout"), timeout);
      try {
        const response = await target.call([{ role: "user", content: prompt }], target.key, {
          maxTokens: 32,
          signal: controller.signal,
        });
        results[index] = {
          provider: target.provider,
          secretName: target.secretName,
          status: "success",
          latencyMs: Date.now() - startedAt,
          httpStatus: response.httpStatus ?? 200,
          model: response.model,
          output: redactDiagnosticText(response.text, configuredSecrets),
        };
      } catch (error) {
        const detail = redactDiagnosticText(error instanceof Error ? error.message : String(error), configuredSecrets);
        const statusMatch = detail.match(/\b(\d{3})\b/);
        results[index] = {
          provider: target.provider,
          secretName: target.secretName,
          status: "error",
          latencyMs: Date.now() - startedAt,
          ...(statusMatch ? { httpStatus: Number(statusMatch[1]) } : {}),
          error: detail.slice(0, 800),
        };
      } finally {
        clearTimeout(timeoutId);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(PROVIDER_KEY_TEST_CONCURRENCY, targets.length) }, () => worker()),
  );
  return results;
}

function redactDiagnosticText(value: string, secrets: string[]): string {
  return secrets.reduce((text, secret) => text.split(secret).join("[redacted]"), value);
}

export const IMAGE_PROVIDERS: Record<string, ImageProviderDefinition> = {
  openai: {
    envKeys: ["OPENAI_API_KEY"],
    call: async (prompt, key) => {
      const model = Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1";
      const size = Deno.env.get("OPENAI_IMAGE_SIZE") || "1024x1024";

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
      const model = Deno.env.get("GEMINI_IMAGE_MODEL") || "gemini-2.5-flash-image-preview";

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
      const model = Deno.env.get("REPLICATE_IMAGE_MODEL") || "black-forest-labs/flux-schnell";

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
              aspect_ratio: Deno.env.get("REPLICATE_IMAGE_ASPECT_RATIO") || "1:1",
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
      const model = Deno.env.get("TOGETHER_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell-Free";

      const res = await fetch("https://api.together.xyz/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          width: Number(Deno.env.get("TOGETHER_IMAGE_WIDTH") || 1024),
          height: Number(Deno.env.get("TOGETHER_IMAGE_HEIGHT") || 1024),
          steps: Number(Deno.env.get("TOGETHER_IMAGE_STEPS") || 4),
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
      const model = Deno.env.get("HUGGINGFACE_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell";

      const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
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
      const model = Deno.env.get("LOVABLE_IMAGE_MODEL") || "google/gemini-2.5-flash-image";

      const res = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          size: Deno.env.get("LOVABLE_IMAGE_SIZE") || "1024x1024",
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
  "ollama",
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
  "lovable",
];

export function mergeTextProviderPriority(configuredPriority: string[] = []): string[] {
  return [...new Set(["ollama", ...configuredPriority, ...DEFAULT_TEXT_PRIORITY])];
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
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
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
      Boolean(row.enabled) && !coolingDown && !Boolean(row.rate_limited) && !Boolean(row.balance_issue),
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

    const provider = PROVIDERS[name];
    if (!provider) continue;
    if (name !== "ollama" && !configured.has(name)) {
      errors[name] = "not configured";
      continue;
    }
    if (name === "ollama" && remainingMs < OLLAMA_TIMEOUT_MS) {
      errors[name] = "skipped because the shared AI request time budget is nearly exhausted";
      continue;
    }

    try {
      const out = name === "ollama"
        ? await ollamaChat(messages, {
            model: opts.model,
            temperature: opts.temperature,
            maxTokens: opts.maxTokens,
            json: opts.json,
            apiKeyEnv: opts.apiKeyEnv,
            signal: opts.signal,
            timeoutMs: opts.timeoutMs,
          })
        : await withTimeout(
            provider.call!(messages, getKey(provider.envKeys) || ""),
            Math.min(REQUEST_TIMEOUT_MS, remainingMs),
            name,
          );
      if (opts.json && safeJSON(out.text) === null) {
        throw new Error(`${name} returned invalid JSON.`);
      }
      opts.recordStatus?.(name, true);
      console.info(`[ai] provider ok fn=${opts.functionName ?? "-"} provider=${name} model=${out.model}`);
      return { text: out.text, provider: name, model: out.model };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors[name] = message.slice(0, 500);
      opts.recordStatus?.(name, false, message);
      console.warn(`[ai] provider failed fn=${opts.functionName ?? "-"} provider=${name}: ${message}`);
    }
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
      { role: "user", content: userPrompt },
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
