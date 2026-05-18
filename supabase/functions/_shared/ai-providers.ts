// Shared provider chain used by all Z-Scribe AI edge functions.
// Tries the user's own API keys in priority order; Lovable AI is last resort.

export type ChatMsg = { role: string; content: string };
export type ProviderResult = { text: string; provider: string; model: string };

async function callOpenAIStyle(opts: {
  url: string; key: string; model: string; messages: ChatMsg[]; extraHeaders?: Record<string, string>;
}): Promise<{ text: string; model: string }> {
  const res = await fetch(opts.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.key}`,
      ...(opts.extraHeaders || {}),
    },
    body: JSON.stringify({ model: opts.model, messages: opts.messages, temperature: 0.7 }),
  });
  if (!res.ok) throw new Error(`${opts.url} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("empty response");
  return { text, model: opts.model };
}

export const PROVIDERS: Record<string, {
  envKeys: string[];
  call: (messages: ChatMsg[], key: string) => Promise<{ text: string; model: string }>;
}> = {
  groq: {
    envKeys: ["GROQ_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.groq.com/openai/v1/chat/completions", key: k, model: "llama-3.3-70b-versatile", messages: m }),
  },
  gemini: {
    envKeys: ["GEMINI_API_KEY", "Gemini_API_Key"],
    call: async (messages, key) => {
      const model = "gemini-2.0-flash";
      const sys = messages.find((m) => m.role === "system")?.content;
      const contents = messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents, ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}) }),
      });
      if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "";
      if (!text) throw new Error("empty gemini response");
      return { text, model };
    },
  },
  openrouter: {
    envKeys: ["OPENROUTER_API_KEY"],
    call: (m, k) => callOpenAIStyle({
      url: "https://openrouter.ai/api/v1/chat/completions", key: k,
      model: "meta-llama/llama-3.3-70b-instruct:free", messages: m,
      extraHeaders: { "HTTP-Referer": "https://z-scribe-hub.lovable.app", "X-Title": "Z-Scribe" },
    }),
  },
  mistral: {
    envKeys: ["MISTRAL_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.mistral.ai/v1/chat/completions", key: k, model: "mistral-small-latest", messages: m }),
  },
  deepseek: {
    envKeys: ["DEEPSEEK_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.deepseek.com/v1/chat/completions", key: k, model: "deepseek-chat", messages: m }),
  },
  qwen: {
    envKeys: ["QWEN_API_KEY", "DASHSCOPE_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", key: k, model: "qwen-plus", messages: m }),
  },
  together: {
    envKeys: ["TOGETHER_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.together.xyz/v1/chat/completions", key: k, model: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", messages: m }),
  },
  fireworks: {
    envKeys: ["FIREWORKS_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.fireworks.ai/inference/v1/chat/completions", key: k, model: "accounts/fireworks/models/llama-v3p3-70b-instruct", messages: m }),
  },
  cerebras: {
    envKeys: ["CEREBRAS_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.cerebras.ai/v1/chat/completions", key: k, model: "llama-3.3-70b", messages: m }),
  },
  huggingface: {
    envKeys: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://router.huggingface.co/v1/chat/completions", key: k, model: "meta-llama/Llama-3.3-70B-Instruct:novita", messages: m }),
  },
  nvidia: {
    envKeys: ["NVIDIA_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://integrate.api.nvidia.com/v1/chat/completions", key: k, model: "meta/llama-3.3-70b-instruct", messages: m }),
  },
  cohere: {
    envKeys: ["COHERE_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://api.cohere.ai/compatibility/v1/chat/completions", key: k, model: "command-r-plus", messages: m }),
  },
  lovable: {
    envKeys: ["LOVABLE_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: k, model: "google/gemini-2.5-flash", messages: m }),
  },
};

export const DEFAULT_PRIORITY = [
  "groq", "gemini", "openrouter", "mistral", "deepseek", "qwen",
  "together", "fireworks", "cerebras", "nvidia", "cohere", "huggingface", "lovable",
];

function getKey(envKeys: string[]): string | null {
  for (const k of envKeys) { const v = Deno.env.get(k); if (v) return v; }
  return null;
}

const ADMIN_ALERT_EMAIL = "SaggyPhiri@outlook.com";
const alertCooldown = new Map<string, number>();
const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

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

export async function callWithFallback(
  messages: ChatMsg[],
  opts: { priority?: string[]; allowLovable?: boolean; enabledMap?: Map<string, boolean>; recordStatus?: (provider: string, success: boolean, error?: string) => void; functionName?: string; userId?: string } = {},
): Promise<ProviderResult> {
  const priority = opts.priority ?? DEFAULT_PRIORITY;
  const allowLovable = opts.allowLovable !== false;
  const errors: Record<string, string> = {};
  let lovableCreditsExhausted = false;
  for (const name of priority) {
    if (name === "lovable" && !allowLovable) continue;
    if (opts.enabledMap && opts.enabledMap.get(name) === false) continue;
    const p = PROVIDERS[name]; if (!p) continue;
    const key = getKey(p.envKeys); if (!key) { errors[name] = "no key"; continue; }
    try {
      const out = await p.call(messages, key);
      opts.recordStatus?.(name, true);
      return { ...out, provider: name };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors[name] = msg.slice(0, 200);
      opts.recordStatus?.(name, false, msg);
      if (name === "lovable" && (msg.includes("402") || /credit/i.test(msg))) {
        lovableCreditsExhausted = true;
      }
    }
  }
  if (lovableCreditsExhausted) {
    await notifyAdminCreditsExhausted(
      opts.functionName || "unknown",
      errors["lovable"] || "AI credits exhausted",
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

export const FRIENDLY_CREDITS_MESSAGE =
  "Our AI tutor is taking a quick breather while we top up its energy. The Z-Scribe team has been notified and is on it — please try again in a few minutes. 🙏";

export function safeJSON<T = any>(text: string): T | null {
  if (!text) return null;
  try { return JSON.parse(text) as T; } catch {}
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]) as T; } catch {} }
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)) as T; } catch {} }
  const a = text.indexOf("["), b = text.lastIndexOf("]");
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)) as T; } catch {} }
  return null;
}

export async function callJsonWithFallback<T = any>(
  systemPrompt: string,
  userPrompt: string,
  opts: { functionName?: string; userId?: string; priority?: string[] } = {},
): Promise<T> {
  const messages: ChatMsg[] = [
    { role: "system", content: `${systemPrompt}\n\nIMPORTANT: Reply with VALID JSON ONLY. No markdown fences, no commentary.` },
    { role: "user", content: userPrompt },
  ];
  const out = await callWithFallback(messages, opts);
  const parsed = safeJSON<T>(out.text);
  if (parsed === null) throw new Error("Invalid JSON response from AI");
  return parsed;
}

export function creditsExhaustedResponse(corsHeaders: Record<string, string>) {
  return new Response(
    JSON.stringify({ error: FRIENDLY_CREDITS_MESSAGE, code: "AI_CREDITS_EXHAUSTED" }),
    { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

export function isCreditsExhaustedError(e: unknown): boolean {
  return !!(e && typeof e === "object" && (e as any).code === "AI_CREDITS_EXHAUSTED");
}
