/// <reference lib="deno.ns" />
//bre

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-su/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  callWithFallback,
  isCreditsExhaustedError,
} from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PROMPT_TYPE = "summary";

const FALLBACK_MSG =
  "This content is not available yet. Z-Scribe is preparing it. You can still practise questions, view other topics, or try again later.";

const LIMIT_MSG =
  "You've used today's AI help. You can still study saved summaries and practice questions.";

const DEFAULT_PROVIDER_PRIORITY = [
  "qwen",
  "dashscope",
  "groq",
  "openrouter",
  "mistral",
  "gemini",
  "openai",
  "cohere",
  "deepseek",
  "fireworks",
  "cerebras",
  "together",
  "huggingface",
  "nvidia",
  "lovable",
];

type SummaryPayload = {
  summary: string;
  provider: string;
  model: string;
  cached?: boolean;
  fallback?: boolean;
  message?: string;
  error?: string;
};

async function sha256(value: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function normalizePriority(value: unknown): string[] {
  if (Array.isArray(value) && value.length > 0) {
    return value
      .map((item) => clean(item).toLowerCase())
      .filter((item) => item.length > 0);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => clean(item).toLowerCase())
          .filter((item) => item.length > 0);
      }
    } catch {
      return value
        .split(",")
        .map((item) => clean(item).toLowerCase())
        .filter((item) => item.length > 0);
    }
  }

  return DEFAULT_PROVIDER_PRIORITY;
}

function buildLocalFallbackSummary(args: {
  subject: string;
  topic: string;
  subtopic: string;
  learningStyle: string;
}): SummaryPayload {
  const { subject, topic, subtopic, learningStyle } = args;

  const summary = `🎯 Key Idea

${subtopic} is part of ${topic} in ${subject}. This section is being prepared, but you can still revise it using this quick Z-Scribe structure.

📖 What to Know

• Learn the main definition or meaning of ${subtopic}.
• Identify the most important keywords used in exam answers.
• Understand how ${subtopic} connects to the larger topic: ${topic}.
• Look for examples, diagrams, formulas, or real-life uses where relevant.
• Practise questions after reading, because questions show you what you truly understand.

📚 Study Method

1. Read the subtopic once.
2. Write the key idea in your own words.
3. List the keywords a marker would expect.
4. Try 3 practice questions.
5. Check what you got wrong.
6. Rewrite your weak points.

💡 Exam Tips

• Do not write vague answers.
• Use the command word correctly.
• Include key terms.
• If a formula is needed, write the formula before substituting values.
• If a diagram is needed, label it clearly.

✍️ Quick Practice

1. State one important fact about ${subtopic}. [1]
2. Describe the main idea of ${subtopic}. [2]
3. Explain how ${subtopic} links to ${topic}. [3]

🌟 Learning Style

This fallback was created for a ${learningStyle || "mixed"} learning style. When AI providers are available again, Z-Scribe will generate a richer full summary with diagrams, examples, formulas, and exam-style guidance.`;

  return {
    summary,
    provider: "local-fallback",
    model: "local-fallback",
    fallback: true,
    message: FALLBACK_MSG,
  };
}

function buildSystemPrompt(args: {
  subject: string;
  topic: string;
  subtopic: string;
  learningStyle: string;
}) {
  return `You are Z-Scribe Summary Engine.

You are an expert LGCSE tutor creating study notes for students in Lesotho.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Learning style: ${args.learningStyle || "mixed"}

The LGCSE follows a Cambridge IGCSE-style structure, but you must write ORIGINAL Z-Scribe content.

Rules:
- Do not copy textbook wording.
- Do not copy ECoL past-paper wording.
- Do not claim the content is official ECoL content.
- Be clear, exam-focused, student-friendly, and interesting.
- Use short sections, not huge boring paragraphs.
- Use emoji headings.
- Use examples where useful.
- Use formulas where needed.
- For equations and powers, prefer textbook formatting like x³, cm³, H₂O, CO₂ where possible.
- For diagrams, include image JSON blocks that can be used by the diagram generator.
- Keep it useful for mobile reading.

Return normal markdown text, not JSON.

Use this structure exactly:

🎯 Key Idea
📖 Definitions
📚 Detailed Notes
📊 Diagrams
🔢 Important Formulas
🌟 Examples & Applications
💡 Exam Tips
⚠️ Common Mistakes
🧠 Memory Tricks
✍️ Practice Questions
✅ Quick Recap`;
}

function buildUserPrompt(args: {
  subject: string;
  topic: string;
  subtopic: string;
  learningStyle: string;
}) {
  return `Create original Z-Scribe LGCSE study notes for:

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Learning style: ${args.learningStyle || "mixed"}

Make the summary thorough but not boring.

For the 📊 Diagrams section, include 1 to 3 diagram request blocks using this exact format:

\`\`\`json
{"type":"image","visualType":"labelled_diagram","title":"short title","prompt":"detailed prompt of at least 20 words for a clean educational diagram, table, graph, flowchart, process, comparison, or formula card"}
\`\`\`

Use visualType values such as:
labelled_diagram, table, comparison, flowchart, process, graph, formula

For practice questions:
- give 2 easy
- 2 medium
- 2 hard
- include marks in square brackets

Make it feel like a smart study coach, not a textbook dump.`;
}

async function recordProviderStatus(args: {
  admin: ReturnType<typeof createClient>;
  provider: string;
  success: boolean;
  error?: string;
}) {
  const { admin, provider, success, error } = args;

  if (!provider) return;

  try {
    if (success) {
      await admin.rpc("record_provider_success", {
        p_provider: provider,
      });
      return;
    }

    const msg = (error || "").toLowerCase();

    await admin.rpc("record_provider_failure", {
      p_provider: provider,
      p_error: error || "error",
      p_rate_limited:
        msg.includes("429") ||
        msg.includes("rate") ||
        msg.includes("quota") ||
        msg.includes("limit"),
      p_balance_issue:
        msg.includes("402") ||
        msg.includes("balance") ||
        msg.includes("credit") ||
        msg.includes("billing") ||
        msg.includes("insufficient"),
    });
  } catch (rpcError) {
    console.error("Provider status RPC failed:", rpcError);

    await admin
      .from("ai_provider_status")
      .update(
        success
          ? {
              last_success_at: new Date().toISOString(),
              last_error: null,
              updated_at: new Date().toISOString(),
            }
          : {
              last_error: (error || "error").slice(0, 500),
              last_failure_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
      )
      .eq("provider", provider)
      .then(({ error: updateError }) => {
        if (updateError) {
          console.error("Provider status fallback update failed:", updateError.message);
        }
      });
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject);
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);
    const learningStyle = clean(body.learningStyle || "mixed");

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "Missing subject, topic, or subtopic",
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error:
          "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
      },
    });

    const authHeader = req.headers.get("Authorization");

    let userId: string | null = null;

    if (authHeader) {
      const { data: userData, error: authError } = await admin.auth.getUser(
        authHeader.replace("Bearer ", ""),
      );

      if (authError) {
        console.error("auth getUser error:", authError.message);
      }

      userId = userData.user?.id ?? null;
    }

    if (!userId) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: "Sign in to generate AI summaries. Showing fallback content.",
      });
    }

    const { data: settings, error: settingsError } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      console.error("ai_settings lookup error:", settingsError.message);
    }

    if (settings?.ai_enabled === false) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: "AI is disabled in admin settings. Showing fallback content.",
      });
    }

    const inputHash = await sha256(
      `${subject}|${topic}|${subtopic}|${learningStyle}`.toLowerCase(),
    );

    const { data: cached, error: cacheError } = await admin
      .from("ai_cache")
      .select("response")
      .eq("prompt_type", PROMPT_TYPE)
      .eq("input_hash", inputHash)
      .maybeSingle();

    if (cacheError) {
      console.error("ai_cache lookup error:", cacheError.message);
    }

    if (cached?.response) {
      return json(200, {
        ...(cached.response as any),
        cached: true,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const dailyLimit = Number(settings?.free_daily_text_limit ?? 15);

    const { data: usage, error: usageError } = await admin
      .from("ai_usage_daily")
      .select("id, count")
      .eq("user_id", userId)
      .eq("usage_date", today)
      .maybeSingle();

    if (usageError) {
      console.error("ai_usage_daily lookup error:", usageError.message);
    }

    if ((usage?.count ?? 0) >= dailyLimit) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: LIMIT_MSG,
      });
    }

    const { data: statusRows, error: statusError } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until, billing_required, model_unavailable");

    if (statusError) {
      console.error("ai_provider_status lookup error:", statusError.message);
    }

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((row: any) => {
      const cooldownActive =
        row.cooldown_until && new Date(row.cooldown_until).getTime() > now;

      const blockedByBilling = Boolean(row.billing_required);
      const blockedByModel = Boolean(row.model_unavailable);

      enabledMap.set(
        row.provider,
        Boolean(row.enabled) &&
          !cooldownActive &&
          !blockedByBilling &&
          !blockedByModel,
      );
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;
    const priority = normalizePriority(settings?.default_provider_priority);

    const messages = [
      {
        role: "system",
        content: buildSystemPrompt({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
      },
      {
        role: "user",
        content: buildUserPrompt({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
      },
    ];

    let result;

    try {
      result = await callWithFallback(messages, {
        functionName: "generate-summary",
        userId,
        priority,
        allowLovable,
        enabledMap,
        recordStatus: (provider: string, success: boolean, error?: string) => {
          recordProviderStatus({
            admin,
            provider,
            success,
            error,
          });
        },
      });
    } catch (e) {
      console.error("generate-summary providers failed:", e);

      const fallback = buildLocalFallbackSummary({
        subject,
        topic,
        subtopic,
        learningStyle,
      });

      return json(200, {
        ...fallback,
        message: isCreditsExhaustedError(e)
          ? "AI providers are out of credits or rate limited. Showing fallback content."
          : FALLBACK_MSG,
        error: e instanceof Error ? e.message : "Unknown AI router error",
      });
    }

    const summary = clean(result.text);

    if (!summary) {
      const fallback = buildLocalFallbackSummary({
        subject,
        topic,
        subtopic,
        learningStyle,
      });

      return json(200, {
        ...fallback,
        message: "AI returned empty content. Showing fallback content.",
      });
    }

    const payload: SummaryPayload = {
      summary,
      provider: result.provider || "ai-router",
      model: result.model || "unknown",
    };

    await admin
      .from("ai_cache")
      .upsert(
        {
          cache_key: `${PROMPT_TYPE}:${inputHash}`,
          prompt_type: PROMPT_TYPE,
          input_hash: inputHash,
          response: payload,
          user_id: userId,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "prompt_type,input_hash",
        },
      )
      .then(({ error }) => {
        if (error) {
          console.error("ai_cache upsert error:", error.message);
        }
      });

    if (usage?.id) {
      await admin
        .from("ai_usage_daily")
        .update({
          count: Number(usage.count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", usage.id)
        .then(({ error }) => {
          if (error) {
            console.error("ai_usage_daily update error:", error.message);
          }
        });
    } else {
      await admin
        .from("ai_usage_daily")
        .insert({
          user_id: userId,
          usage_date: today,
          count: 1,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) {
            console.error("ai_usage_daily insert error:", error.message);
          }
        });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: userId,
        task_type: "summary",
        provider: payload.provider,
        model: payload.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(summary.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        if (error) {
          console.error("ai_usage insert error:", error.message);
        }
      });

    return json(200, payload);
  } catch (e) {
    console.error("generate-summary error:", e);

    return json(200, {
      fallback: true,
      message: FALLBACK_MSG,
      error: e instanceof Error ? e.message : "Unknown error",
    });
  }
});pabase-client-runtime-version",
};

const PROMPT_TYPE = "summary";

const FALLBACK_MSG =
  "This content is not available yet. Z-Scribe is preparing it. You can still practise questions, view other topics, or try again later.";

const LIMIT_MSG = "You've used today's AI help. You can still study saved summaries and practice questions.";

const DEFAULT_PROVIDER_PRIORITY = [
  "qwen",
  "dashscope",
  "groq",
  "openrouter",
  "mistral",
  "gemini",
  "openai",
  "cohere",
  "deepseek",
  "fireworks",
  "cerebras",
  "together",
  "huggingface",
  "nvidia",
  "lovable",
];

type SummaryPayload = {
  summary: string;
  provider: string;
  model: string;
  cached?: boolean;
  fallback?: boolean;
  message?: string;
  error?: string;
};

async function sha256(value: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));

  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function normalizePriority(value: unknown): string[] {
  if (Array.isArray(value) && value.length > 0) {
    return value.map((item) => clean(item).toLowerCase()).filter((item) => item.length > 0);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.map((item) => clean(item).toLowerCase()).filter((item) => item.length > 0);
      }
    } catch {
      return value
        .split(",")
        .map((item) => clean(item).toLowerCase())
        .filter((item) => item.length > 0);
    }
  }

  return DEFAULT_PROVIDER_PRIORITY;
}

function buildLocalFallbackSummary(args: {
  subject: string;
  topic: string;
  subtopic: string;
  learningStyle: string;
}): SummaryPayload {
  const { subject, topic, subtopic, learningStyle } = args;

  const summary = `🎯 Key Idea

${subtopic} is part of ${topic} in ${subject}. This section is being prepared, but you can still revise it using this quick Z-Scribe structure.

📖 What to Know

• Learn the main definition or meaning of ${subtopic}.
• Identify the most important keywords used in exam answers.
• Understand how ${subtopic} connects to the larger topic: ${topic}.
• Look for examples, diagrams, formulas, or real-life uses where relevant.
• Practise questions after reading, because questions show you what you truly understand.

📚 Study Method

1. Read the subtopic once.
2. Write the key idea in your own words.
3. List the keywords a marker would expect.
4. Try 3 practice questions.
5. Check what you got wrong.
6. Rewrite your weak points.

💡 Exam Tips

• Do not write vague answers.
• Use the command word correctly.
• Include key terms.
• If a formula is needed, write the formula before substituting values.
• If a diagram is needed, label it clearly.

✍️ Quick Practice

1. State one important fact about ${subtopic}. [1]
2. Describe the main idea of ${subtopic}. [2]
3. Explain how ${subtopic} links to ${topic}. [3]

🌟 Learning Style

This fallback was created for a ${learningStyle || "mixed"} learning style. When AI providers are available again, Z-Scribe will generate a richer full summary with diagrams, examples, formulas, and exam-style guidance.`;

  return {
    summary,
    provider: "local-fallback",
    model: "local-fallback",
    fallback: true,
    message: FALLBACK_MSG,
  };
}

function buildSystemPrompt(args: { subject: string; topic: string; subtopic: string; learningStyle: string }) {
  return `You are Z-Scribe Summary Engine.

You are an expert LGCSE tutor creating study notes for students in Lesotho.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Learning style: ${args.learningStyle || "mixed"}

The LGCSE follows a Cambridge IGCSE-style structure, but you must write ORIGINAL Z-Scribe content.

Rules:
- Do not copy textbook wording.
- Do not copy ECoL past-paper wording.
- Do not claim the content is official ECoL content.
- Be clear, exam-focused, student-friendly, and interesting.
- Use short sections, not huge boring paragraphs.
- Use emoji headings.
- Use examples where useful.
- Use formulas where needed.
- For equations and powers, prefer textbook formatting like x³, cm³, H₂O, CO₂ where possible.
- For diagrams, include image JSON blocks that can be used by the diagram generator.
- Keep it useful for mobile reading.

Return normal markdown text, not JSON.

Use this structure exactly:

🎯 Key Idea
📖 Definitions
📚 Detailed Notes
📊 Diagrams
🔢 Important Formulas
🌟 Examples & Applications
💡 Exam Tips
⚠️ Common Mistakes
🧠 Memory Tricks
✍️ Practice Questions
✅ Quick Recap`;
}

function buildUserPrompt(args: { subject: string; topic: string; subtopic: string; learningStyle: string }) {
  return `Create original Z-Scribe LGCSE study notes for:

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Learning style: ${args.learningStyle || "mixed"}

Make the summary thorough but not boring.

For the 📊 Diagrams section, include 1 to 3 diagram request blocks using this exact format:

\`\`\`json
{"type":"image","visualType":"labelled_diagram","title":"short title","prompt":"detailed prompt of at least 20 words for a clean educational diagram, table, graph, flowchart, process, comparison, or formula card"}
\`\`\`

Use visualType values such as:
labelled_diagram, table, comparison, flowchart, process, graph, formula

For practice questions:
- give 2 easy
- 2 medium
- 2 hard
- include marks in square brackets

Make it feel like a smart study coach, not a textbook dump.`;
}

async function recordProviderStatus(args: {
  admin: ReturnType<typeof createClient>;
  provider: string;
  success: boolean;
  error?: string;
}) {
  const { admin, provider, success, error } = args;

  if (!provider) return;

  try {
    if (success) {
      await admin.rpc("record_provider_success", {
        p_provider: provider,
      });
      return;
    }

    const msg = (error || "").toLowerCase();

    await admin.rpc("record_provider_failure", {
      p_provider: provider,
      p_error: error || "error",
      p_rate_limited: msg.includes("429") || msg.includes("rate") || msg.includes("quota") || msg.includes("limit"),
      p_balance_issue:
        msg.includes("402") ||
        msg.includes("balance") ||
        msg.includes("credit") ||
        msg.includes("billing") ||
        msg.includes("insufficient"),
    });
  } catch (rpcError) {
    console.error("Provider status RPC failed:", rpcError);

    await admin
      .from("ai_provider_status")
      .update(
        success
          ? {
              last_success_at: new Date().toISOString(),
              last_error: null,
              updated_at: new Date().toISOString(),
            }
          : {
              last_error: (error || "error").slice(0, 500),
              last_failure_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
      )
      .eq("provider", provider)
      .then(({ error: updateError }) => {
        if (updateError) {
          console.error("Provider status fallback update failed:", updateError.message);
        }
      });
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject);
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);
    const learningStyle = clean(body.learningStyle || "mixed");

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "Missing subject, topic, or subtopic",
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error: "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
      },
    });

    const authHeader = req.headers.get("Authorization");

    let userId: string | null = null;

    if (authHeader) {
      const { data: userData, error: authError } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

      if (authError) {
        console.error("auth getUser error:", authError.message);
      }

      userId = userData.user?.id ?? null;
    }

    if (!userId) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: "Sign in to generate AI summaries. Showing fallback content.",
      });
    }

    const { data: settings, error: settingsError } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      console.error("ai_settings lookup error:", settingsError.message);
    }

    if (settings?.ai_enabled === false) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: "AI is disabled in admin settings. Showing fallback content.",
      });
    }

    const inputHash = await sha256(`${subject}|${topic}|${subtopic}|${learningStyle}`.toLowerCase());

    const { data: cached, error: cacheError } = await admin
      .from("ai_cache")
      .select("response")
      .eq("prompt_type", PROMPT_TYPE)
      .eq("input_hash", inputHash)
      .maybeSingle();

    if (cacheError) {
      console.error("ai_cache lookup error:", cacheError.message);
    }

    if (cached?.response) {
      return json(200, {
        ...(cached.response as any),
        cached: true,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const dailyLimit = Number(settings?.free_daily_text_limit ?? 15);

    const { data: usage, error: usageError } = await admin
      .from("ai_usage_daily")
      .select("id, count")
      .eq("user_id", userId)
      .eq("usage_date", today)
      .maybeSingle();

    if (usageError) {
      console.error("ai_usage_daily lookup error:", usageError.message);
    }

    if ((usage?.count ?? 0) >= dailyLimit) {
      return json(200, {
        ...buildLocalFallbackSummary({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
        message: LIMIT_MSG,
      });
    }

    const { data: statusRows, error: statusError } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until, billing_required, model_unavailable");

    if (statusError) {
      console.error("ai_provider_status lookup error:", statusError.message);
    }

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((row: any) => {
      const cooldownActive = row.cooldown_until && new Date(row.cooldown_until).getTime() > now;

      const blockedByBilling = Boolean(row.billing_required);
      const blockedByModel = Boolean(row.model_unavailable);

      enabledMap.set(row.provider, Boolean(row.enabled) && !cooldownActive && !blockedByBilling && !blockedByModel);
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;
    const priority = normalizePriority(settings?.default_provider_priority);

    const messages = [
      {
        role: "system",
        content: buildSystemPrompt({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
      },
      {
        role: "user",
        content: buildUserPrompt({
          subject,
          topic,
          subtopic,
          learningStyle,
        }),
      },
    ];

    let result;

    try {
      result = await callWithFallback(messages, {
        functionName: "generate-summary",
        userId,
        priority,
        allowLovable,
        enabledMap,
        recordStatus: (provider: string, success: boolean, error?: string) => {
          recordProviderStatus({
            admin,
            provider,
            success,
            error,
          });
        },
      });
    } catch (e) {
      console.error("generate-summary providers failed:", e);

      const fallback = buildLocalFallbackSummary({
        subject,
        topic,
        subtopic,
        learningStyle,
      });

      return json(200, {
        ...fallback,
        message: isCreditsExhaustedError(e)
          ? "AI providers are out of credits or rate limited. Showing fallback content."
          : FALLBACK_MSG,
        error: e instanceof Error ? e.message : "Unknown AI router error",
      });
    }

    const summary = clean(result.text);

    if (!summary) {
      const fallback = buildLocalFallbackSummary({
        subject,
        topic,
        subtopic,
        learningStyle,
      });

      return json(200, {
        ...fallback,
        message: "AI returned empty content. Showing fallback content.",
      });
    }

    const payload: SummaryPayload = {
      summary,
      provider: result.provider || "ai-router",
      model: result.model || "unknown",
    };

    await admin
      .from("ai_cache")
      .upsert(
        {
          cache_key: `${PROMPT_TYPE}:${inputHash}`,
          prompt_type: PROMPT_TYPE,
          input_hash: inputHash,
          response: payload,
          user_id: userId,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "prompt_type,input_hash",
        },
      )
      .then(({ error }) => {
        if (error) {
          console.error("ai_cache upsert error:", error.message);
        }
      });

    if (usage?.id) {
      await admin
        .from("ai_usage_daily")
        .update({
          count: Number(usage.count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", usage.id)
        .then(({ error }) => {
          if (error) {
            console.error("ai_usage_daily update error:", error.message);
          }
        });
    } else {
      await admin
        .from("ai_usage_daily")
        .insert({
          user_id: userId,
          usage_date: today,
          count: 1,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) {
            console.error("ai_usage_daily insert error:", error.message);
          }
        });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: userId,
        task_type: "summary",
        provider: payload.provider,
        model: payload.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(summary.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        if (error) {
          console.error("ai_usage insert error:", error.message);
        }
      });

    return json(200, payload);
  } catch (e) {
    console.error("generate-summary error:", e);

    return json(200, {
      fallback: true,
      message: FALLBACK_MSG,
      error: e instanceof Error ? e.message : "Unknown error",
    });
  }
});
