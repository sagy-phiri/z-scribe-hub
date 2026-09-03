/// <reference lib="deno.ns" />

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

export type ImageProviderResult = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
};

type TextProviderDefinition = {
  envKeys: string[];
  call: (messages: ChatMsg[], key: string) => Promise<{ text: string; model: string }>;
};

type ImageProviderDefinition = {
  envKeys: string[];
  call: (prompt: string, key: string) => Promise<{ base64: string; mimeType: string; model: string }>;
};

const REQUEST_TIMEOUT_MS = 20000;
const IMAGE_REQUEST_TIMEOUT_MS = 90000;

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
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
}): Promise<{ text: string; model: string }> {
  const cleaned = cleanMessages(opts.messages);

  const res = await fetch(opts.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.key}`,
      ...(opts.extraHeaders || {}),
    },
    body: JSON.stringify({
      model: opts.model,
      messages: cleaned,
      temperature: 0.7,
      max_tokens: 2200,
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
  };
}

async function callOllama(messages: ChatMsg[], baseUrl: string): Promise<{ text: string; model: string }> {
  const model = Deno.env.get("OLLAMA_MODEL") || "llama3.2:latest";
  const url = `${baseUrl.replace(/\/+$/, "")}/api/chat`;
  const accessClientId = Deno.env.get("CLOUDFLARE_ACCESS_CLIENT_ID");
  const accessClientSecret = Deno.env.get("CLOUDFLARE_ACCESS_CLIENT_SECRET");

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessClientId && accessClientSecret
        ? {
            "CF-Access-Client-Id": accessClientId,
            "CF-Access-Client-Secret": accessClientSecret,
          }
        : {}),
    },
    body: JSON.stringify({
      model,
      messages: cleanMessages(messages),
      stream: false,
      options: { temperature: 0.7, num_predict: 2200 },
    }),
  });

  if (!res.ok) {
    throw new Error(`ollama ${res.status}: ${(await res.text()).slice(0, 500)}`);
  }

  const data = await res.json();
  const text = data.message?.content ?? "";

  if (!String(text).trim()) {
    throw new Error("ollama empty response");
  }

  return { text: String(text), model: String(data.model || model) };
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
  // OLLAMA_BASE_URL is an Edge Function setting containing the HTTPS tunnel URL,
  // never a browser-visible value. Ollama itself does not require an API key.
  ollama: {
    envKeys: ["OLLAMA_BASE_URL"],
    call: (messages, baseUrl) => callOllama(messages, baseUrl),
  },

  groq: {
    envKeys: ["GROQ_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        key: k,
        model: Deno.env.get("GROQ_MODEL") || "llama-3.1-8b-instant",
        messages: m,
      }),
  },

  gemini: {
    envKeys: ["GEMINI_API_KEY", "Gemini_API_Key", "Germini_API_KEY", "GOOGLE_API_KEY"],
    call: async (messages, key) => {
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
            maxOutputTokens: 2200,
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

      return { text, model };
    },
  },

  openrouter: {
    envKeys: ["OPENROUTER_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "openrouter",
        url: "https://openrouter.ai/api/v1/chat/completions",
        key: k,
        model: Deno.env.get("OPENROUTER_MODEL") || "meta-llama/llama-3.1-8b-instruct:free",
        messages: m,
        extraHeaders: {
          "HTTP-Referer": "https://z-scribe-hub.lovable.app",
          "X-Title": "Z-Scribe",
        },
      }),
  },

  mistral: {
    envKeys: ["MISTRAL_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "mistral",
        url: "https://api.mistral.ai/v1/chat/completions",
        key: k,
        model: Deno.env.get("MISTRAL_MODEL") || "mistral-small-latest",
        messages: m,
      }),
  },

  deepseek: {
    envKeys: ["DEEPSEEK_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "deepseek",
        url: "https://api.deepseek.com/v1/chat/completions",
        key: k,
        model: Deno.env.get("DEEPSEEK_MODEL") || "deepseek-chat",
        messages: m,
      }),
  },

  openai: {
    envKeys: ["OPENAI_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "openai",
        url: "https://api.openai.com/v1/chat/completions",
        key: k,
        model: Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini",
        messages: m,
      }),
  },

  qwen: {
    envKeys: ["QWEN_API_KEY", "DASHSCOPE_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "qwen",
        url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
        key: k,
        model: Deno.env.get("QWEN_MODEL") || "qwen-plus",
        messages: m,
      }),
  },

  together: {
    envKeys: ["TOGETHER_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "together",
        url: "https://api.together.xyz/v1/chat/completions",
        key: k,
        model: Deno.env.get("TOGETHER_MODEL") || "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
        messages: m,
      }),
  },

  fireworks: {
    envKeys: ["FIREWORKS_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "fireworks",
        url: "https://api.fireworks.ai/inference/v1/chat/completions",
        key: k,
        model: Deno.env.get("FIREWORKS_MODEL") || "accounts/fireworks/models/llama-v3p1-8b-instruct",
        messages: m,
      }),
  },

  cerebras: {
    envKeys: ["CEREBRAS_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "cerebras",
        url: "https://api.cerebras.ai/v1/chat/completions",
        key: k,
        model: Deno.env.get("CEREBRAS_MODEL") || "llama3.1-8b",
        messages: m,
      }),
  },

  nvidia: {
    envKeys: ["NVIDIA_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "nvidia",
        url: "https://integrate.api.nvidia.com/v1/chat/completions",
        key: k,
        model: Deno.env.get("NVIDIA_MODEL") || "meta/llama-3.1-8b-instruct",
        messages: m,
      }),
  },

  cohere: {
    envKeys: ["COHERE_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "cohere",
        url: "https://api.cohere.ai/compatibility/v1/chat/completions",
        key: k,
        model: Deno.env.get("COHERE_MODEL") || "command-r",
        messages: m,
      }),
  },

  huggingface: {
    envKeys: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "huggingface",
        url: "https://router.huggingface.co/v1/chat/completions",
        key: k,
        model: Deno.env.get("HUGGINGFACE_MODEL") || "meta-llama/Llama-3.1-8B-Instruct:novita",
        messages: m,
      }),
  },

  replicate_text: {
    envKeys: ["REPLICATE_API_TOKEN"],
    call: async (messages, key) => {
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
        body: JSON.stringify({
          input: {
            prompt,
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
      };
    },
  },

  lovable: {
    envKeys: ["LOVABLE_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "lovable",
        url: "https://ai.gateway.lovable.dev/v1/chat/completions",
        key: k,
        model: Deno.env.get("LOVABLE_MODEL") || "google/gemini-2.5-flash-lite",
        messages: m,
      }),
  },
};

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
  "gemini",
  "openrouter",
  "groq",
  "mistral",
  "deepseek",
  "openai",
  "qwen",
  "together",
  "fireworks",
  "cerebras",
  "nvidia",
  "cohere",
  "huggingface",
  "replicate_text",
  "lovable",
];

export const DEFAULT_IMAGE_PRIORITY = ["openai", "gemini", "replicate", "together", "huggingface", "lovable"];

// Backwards compatibility for your old imports.
export const DEFAULT_PRIORITY = DEFAULT_TEXT_PRIORITY;

const ADMIN_ALERT_EMAIL = "SaggyPhiri@outlook.com";
const alertCooldown = new Map<string, number>();
const ALERT_COOLDOWN_MS = 30 * 60 * 1000;

function isQuotaOrCreditsMessage(message: string) {
  const lower = message.toLowerCase();

  return (
    lower.includes("402") ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("credit") ||
    lower.includes("credits") ||
    lower.includes("billing") ||
    lower.includes("insufficient") ||
    lower.includes("payment") ||
    lower.includes("rate limit") ||
    lower.includes("rate_limit") ||
    lower.includes("too many requests")
  );
}

async function notifyAdminCreditsExhausted(functionName: string, errorMessage: string, userId?: string) {
  try {
    const last = alertCooldown.get(functionName) || 0;

    if (Date.now() - last < ALERT_COOLDOWN_MS) return;

    alertCooldown.set(functionName, Date.now());

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) return;

    await fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
      },
      body: JSON.stringify({
        templateName: "ai-credits-alert",
        recipientEmail: ADMIN_ALERT_EMAIL,
        idempotencyKey: `ai-credits-${functionName}-${Math.floor(Date.now() / ALERT_COOLDOWN_MS)}`,
        templateData: {
          functionName,
          errorMessage: errorMessage.slice(0, 300),
          triggeredAt: new Date().toISOString(),
          userId,
        },
      }),
    }).catch((e) => console.error("admin alert email failed", e));
  } catch (e) {
    console.error("notifyAdminCreditsExhausted error", e);
  }
}

async function logProviderAttempt(args: {
  functionName?: string;
  userId?: string;
  provider: string;
  model?: string;
  success: boolean;
  error?: string;
  capability?: "text" | "image";
}) {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) return;

    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.4");

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    await admin.from("ai_usage").insert({
      user_id: args.userId || null,
      task_type: args.functionName || "unknown",
      provider: args.provider,
      model: args.model || null,
      success: args.success,
      error_message: args.error || null,
      capability: args.capability || "text",
      created_at: new Date().toISOString(),
    });
  } catch {
    // Logging must never break AI.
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
  } = {},
): Promise<ProviderResult> {
  const priority = opts.priority ?? DEFAULT_TEXT_PRIORITY;
  const allowLovable = opts.allowLovable !== false;
  const errors: Record<string, string> = {};

  let creditsOrQuotaProblem = false;

  for (const name of priority) {
    if (name === "lovable" && !allowLovable) continue;
    if (opts.enabledMap && opts.enabledMap.get(name) === false) continue;

    const provider = PROVIDERS[name];

    if (!provider) continue;

    const key = getKey(provider.envKeys);

    if (!key) {
      errors[name] = "no key";
      continue;
    }

    try {
      const out = await withTimeout(provider.call(messages, key), REQUEST_TIMEOUT_MS, name);

      opts.recordStatus?.(name, true);

      await logProviderAttempt({
        functionName: opts.functionName,
        userId: opts.userId,
        provider: name,
        model: out.model,
        success: true,
        capability: "text",
      });

      return {
        text: out.text,
        provider: name,
        model: out.model,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);

      errors[name] = msg.slice(0, 500);

      opts.recordStatus?.(name, false, msg);

      await logProviderAttempt({
        functionName: opts.functionName,
        userId: opts.userId,
        provider: name,
        model: undefined,
        success: false,
        error: msg.slice(0, 500),
        capability: "text",
      });

      if (isQuotaOrCreditsMessage(msg)) {
        creditsOrQuotaProblem = true;
      }

      continue;
    }
  }

  if (creditsOrQuotaProblem) {
    await notifyAdminCreditsExhausted(
      opts.functionName || "unknown",
      JSON.stringify(errors).slice(0, 500),
      opts.userId,
    );

    const err: any = new Error("AI_CREDITS_EXHAUSTED");
    err.code = "AI_CREDITS_EXHAUSTED";
    err.providerErrors = errors;
    throw err;
  }

  const err: any = new Error(`All providers failed: ${JSON.stringify(errors)}`);
  err.providerErrors = errors;
  throw err;
}

export async function callImageWithFallback(
  prompt: string,
  opts: {
    priority?: string[];
    allowLovable?: boolean;
    enabledMap?: Map<string, boolean>;
    recordStatus?: (provider: string, success: boolean, error?: string) => void;
    functionName?: string;
    userId?: string;
  } = {},
): Promise<ImageProviderResult> {
  const priority = opts.priority ?? DEFAULT_IMAGE_PRIORITY;
  const allowLovable = opts.allowLovable !== false;
  const errors: Record<string, string> = {};

  let creditsOrQuotaProblem = false;

  const cleanPrompt = clean(prompt);

  if (!cleanPrompt) {
    throw new Error("Missing image prompt");
  }

  for (const name of priority) {
    if (name === "lovable" && !allowLovable) continue;
    if (opts.enabledMap && opts.enabledMap.get(name) === false) continue;

    const provider = IMAGE_PROVIDERS[name];

    if (!provider) continue;

    const key = getKey(provider.envKeys);

    if (!key) {
      errors[name] = "no key";
      continue;
    }

    try {
      const out = await withTimeout(provider.call(cleanPrompt, key), IMAGE_REQUEST_TIMEOUT_MS, `${name}-image`);

      if (!out.base64 || !out.mimeType) {
        throw new Error(`${name} returned no image bytes`);
      }

      opts.recordStatus?.(name, true);

      await logProviderAttempt({
        functionName: opts.functionName || "image_generation",
        userId: opts.userId,
        provider: name,
        model: out.model,
        success: true,
        capability: "image",
      });

      return {
        base64: out.base64,
        mimeType: out.mimeType,
        provider: name,
        model: out.model,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);

      errors[name] = msg.slice(0, 700);

      opts.recordStatus?.(name, false, msg);

      await logProviderAttempt({
        functionName: opts.functionName || "image_generation",
        userId: opts.userId,
        provider: name,
        model: undefined,
        success: false,
        error: msg.slice(0, 500),
        capability: "image",
      });

      if (isQuotaOrCreditsMessage(msg)) {
        creditsOrQuotaProblem = true;
      }

      continue;
    }
  }

  if (creditsOrQuotaProblem) {
    await notifyAdminCreditsExhausted(
      opts.functionName || "image_generation",
      JSON.stringify(errors).slice(0, 500),
      opts.userId,
    );

    const err: any = new Error("AI_IMAGE_CREDITS_EXHAUSTED");
    err.code = "AI_CREDITS_EXHAUSTED";
    err.providerErrors = errors;
    throw err;
  }

  const err: any = new Error(`All image providers failed: ${JSON.stringify(errors)}`);
  err.providerErrors = errors;
  throw err;
}

export const FRIENDLY_CREDITS_MESSAGE =
  "Our AI tutor is taking a quick breather while we top up its energy. The Z-Scribe team has been notified and is on it — please try again in a few minutes. 🙏";

export function safeJSON<T = any>(text: string): T | null {
  if (!text) return null;

  try {
    return JSON.parse(text) as T;
  } catch {
    // continue
  }

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);

  if (fence) {
    try {
      return JSON.parse(fence[1]) as T;
    } catch {
      // continue
    }
  }

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");

  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1)) as T;
    } catch {
      // continue
    }
  }

  const a = text.indexOf("[");
  const b = text.lastIndexOf("]");

  if (a >= 0 && b > a) {
    try {
      return JSON.parse(text.slice(a, b + 1)) as T;
    } catch {
      // continue
    }
  }

  return null;
}

export async function callJsonWithFallback<T = any>(
  systemPrompt: string,
  userPrompt: string,
  opts: {
    functionName?: string;
    userId?: string;
    priority?: string[];
  } = {},
): Promise<T> {
  const messages: ChatMsg[] = [
    {
      role: "system",
      content: `${systemPrompt}

IMPORTANT:
Reply with VALID JSON ONLY.
No markdown fences.
No commentary.
No explanation outside JSON.`,
    },
    {
      role: "user",
      content: userPrompt,
    },
  ];

  const out = await callWithFallback(messages, opts);
  const parsed = safeJSON<T>(out.text);

  if (parsed === null) {
    throw new Error("Invalid JSON response from AI");
  }

  return parsed;
}

export function creditsExhaustedResponse(corsHeaders: Record<string, string>) {
  return new Response(
    JSON.stringify({
      error: FRIENDLY_CREDITS_MESSAGE,
      code: "AI_CREDITS_EXHAUSTED",
    }),
    {
      status: 503,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    },
  );
}

export function isCreditsExhaustedError(e: unknown): boolean {
  return !!(e && typeof e === "object" && (e as any).code === "AI_CREDITS_EXHAUSTED");
}
