/// <reference lib="deno.ns" />

// Shared provider chain used by all Z-Scribe AI edge functions.
// Tries the user's own API keys in priority order.
// Lovable AI is last resort.

export type ChatMsg = {
  role: "system" | "user" | "assistant" | string;
  content: string;
};

export type ProviderResult = {
  text: string;
  provider: string;
  model: string;
};

type ProviderDefinition = {
  envKeys: string[];
  call: (messages: ChatMsg[], key: string) => Promise<{ text: string; model: string }>;
};

const REQUEST_TIMEOUT_MS = 20000;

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

export const PROVIDERS: Record<string, ProviderDefinition> = {
  groq: {
    envKeys: ["GROQ_API_KEY"],
    call: (m, k) =>
      callOpenAIStyle({
        providerName: "groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        key: k,
        // Groq
        model: Deno.env.get("GROQ_MODEL") || "llama-3.1-8b-instant",
        messages: m,
      }),
  },

  gemini: {
    envKeys: ["GEMINI_API_KEY", "Gemini_API_Key", "GOOGLE_API_KEY"],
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

export const DEFAULT_PRIORITY = [
  "groq",
  "gemini",
  "openrouter",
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
  "lovable",
];

function getKey(envKeys: string[]): string | null {
  for (const k of envKeys) {
    const v = Deno.env.get(k);
    if (v) return v;
  }

  return null;
}

const ADMIN_ALERT_EMAIL = "SaggyPhiri@outlook.com";
const alertCooldown = new Map<string, number>();
const ALERT_COOLDOWN_MS = 30 * 60 * 1000;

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
  const priority = opts.priority ?? DEFAULT_PRIORITY;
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
