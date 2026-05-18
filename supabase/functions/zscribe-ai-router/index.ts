// Z-Scribe AI Router — single entry point for all AI text generation.
// Flow: DB content → cache → quota → provider chain → save → return.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_MSG =
  "This content is not available yet. Z-Scribe is preparing it. You can still practise questions, view other topics, or try again later.";

type TaskType = "summary" | "question" | "explanation" | "hint" | "marking_feedback" | "chat";

interface RouterBody {
  task_type: TaskType;
  subject?: string;
  topic?: string;
  subtopic?: string;
  input?: string;          // free-form prompt input
  messages?: { role: string; content: string }[];
  difficulty?: string;
  count?: number;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Provider adapters ----------
// Each returns { text, model } or throws.
type ChatMsg = { role: string; content: string };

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
  if (!res.ok) throw new Error(`${opts.url} ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("empty response");
  return { text, model: opts.model };
}

const PROVIDERS: Record<string, {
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
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents, ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}) }),
      });
      if (!res.ok) throw new Error(`gemini ${res.status}: ${await res.text()}`);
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
    call: (m, k) => callOpenAIStyle({
      url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
      key: k, model: "qwen-plus", messages: m,
    }),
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
    call: (m, k) => callOpenAIStyle({
      url: "https://router.huggingface.co/v1/chat/completions", key: k,
      model: "meta-llama/Llama-3.3-70B-Instruct:novita", messages: m,
    }),
  },
  lovable: {
    envKeys: ["LOVABLE_API_KEY"],
    call: (m, k) => callOpenAIStyle({ url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: k, model: "google/gemini-2.5-flash", messages: m }),
  },
};

function getKey(envKeys: string[]): string | null {
  for (const k of envKeys) {
    const v = Deno.env.get(k);
    if (v) return v;
  }
  return null;
}

// ---------- Prompts ----------
function buildPrompt(body: RouterBody): ChatMsg[] {
  const { task_type, subject, topic, subtopic, input, difficulty, count } = body;
  if (body.messages?.length) return body.messages;

  if (task_type === "summary") {
    return [
      {
        role: "system",
        content: `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor. Write ORIGINAL Z-Scribe study notes — never copy ECoL past-paper text verbatim. Be syllabus-aligned, exam-focused, concise but complete, and easy for LGCSE students. Reply with VALID JSON ONLY (no markdown fences) matching the exact schema requested.`,
      },
      {
        role: "user",
        content: `Create a Z-Scribe summary for subtopic "${subtopic}" (topic: ${topic}, subject: ${subject}).

Return JSON with EXACTLY these keys:
{
  "title": "short student-friendly title",
  "short_summary": "1-3 paragraph student-friendly explanation",
  "key_definitions": [{"term":"...", "definition":"..."}],
  "must_know_points": ["...","..."],
  "exam_tips": ["...","..."],
  "common_mistakes": ["...","..."],
  "quick_revision_checklist": ["...","..."],
  "syllabus_alignment_notes": "short note tying to LGCSE syllabus"
}

Rules: 4-8 items per array. Original wording. Exam-focused.`,
      },
    ];
  }

  if (task_type === "question") {
    return [
      { role: "system", content: `You are an LGCSE examiner. Generate ORIGINAL LGCSE-style practice questions (do not copy past papers). Reply with VALID JSON ONLY.` },
      {
        role: "user",
        content: `Generate ${count || 5} ${difficulty || "mixed-difficulty"} practice question(s) for "${subtopic}" (${topic}, ${subject}).

Return JSON: { "questions": [ { "difficulty":"easy|medium|hard", "question_type":"short_answer|structured|essay", "marks":1, "question_text":"...", "model_answer":"...", "marking_points":["..."], "accepted_keywords":["..."], "explanation":"...", "common_mistakes":["..."], "exam_skill_tested":"..." } ] }`,
      },
    ];
  }

  // explanation / hint / marking_feedback / chat
  return [
    { role: "system", content: `You are a friendly LGCSE tutor. Be concise, clear, and exam-focused.` },
    { role: "user", content: input || "Help me with this." },
  ];
}

function safeJSON(text: string): any | null {
  try { return JSON.parse(text); } catch {}
  // strip ```json fences
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1]); } catch {} }
  // extract first {...}
  const i = text.indexOf("{"); const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

// ---------- Main ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // Auth (optional but recommended)
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isAdmin = false;
    if (authHeader) {
      const { data } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
      userId = data.user?.id ?? null;
      if (userId) {
        const { data: roleRow } = await admin
          .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
        isAdmin = !!roleRow;
      }
    }

    const body = (await req.json()) as RouterBody;
    if (!body?.task_type) return json(400, { error: "task_type required" });

    // Load settings
    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (settings?.ai_enabled === false) return json(200, { fallback: true, message: FALLBACK_MSG });

    // 1) DB-first for summary/question
    if (body.task_type === "summary" && body.subject && body.topic && body.subtopic) {
      const { data: existing } = await admin
        .from("zscribe_summaries")
        .select("*")
        .eq("subject", body.subject).eq("topic", body.topic).eq("subtopic", body.subtopic)
        .maybeSingle();
      if (existing) return json(200, { source: "db", summary: existing });
    }
    if (body.task_type === "question" && body.subject && body.topic && body.subtopic) {
      const { data: existing } = await admin
        .from("zscribe_questions").select("*")
        .eq("subject", body.subject).eq("topic", body.topic).eq("subtopic", body.subtopic)
        .eq("status", "approved")
        .limit(body.count || 5);
      if (existing && existing.length >= (body.count || 5)) {
        return json(200, { source: "db", questions: existing });
      }
    }

    // 2) Cache
    const inputHash = await sha256(JSON.stringify({
      t: body.task_type, s: body.subject, tp: body.topic, st: body.subtopic,
      i: body.input, d: body.difficulty, c: body.count, m: body.messages,
    }));
    const cacheKey = `${body.task_type}:${inputHash}`;
    const { data: cached } = await admin.from("ai_cache_v2").select("response").eq("cache_key", cacheKey).maybeSingle();
    if (cached?.response) return json(200, { source: "cache", ...(cached.response as any) });

    // 3) Quota
    if (userId) {
      const limit = isAdmin ? (settings?.admin_daily_text_limit ?? 100) : (settings?.free_daily_text_limit ?? 3);
      const since = new Date(); since.setHours(0, 0, 0, 0);
      const { count } = await admin.from("ai_usage")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId).gte("created_at", since.toISOString());
      if ((count ?? 0) >= limit) {
        return json(200, { fallback: true, message: "You've used today's AI help. You can still study saved summaries and questions." });
      }
    }

    // 4) Provider chain
    const priority: string[] = settings?.default_provider_priority ?? [
      "groq", "gemini", "openrouter", "mistral", "deepseek", "qwen",
      "together", "fireworks", "cerebras", "huggingface", "lovable",
    ];
    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled");
    const enabledMap = new Map((statusRows ?? []).map((r) => [r.provider, r.enabled]));
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const messages = buildPrompt(body);
    let chosen: { text: string; model: string; provider: string } | null = null;
    const errors: Record<string, string> = {};

    for (const name of priority) {
      if (name === "lovable" && !allowLovable) continue;
      if (enabledMap.get(name) === false) continue;
      const p = PROVIDERS[name]; if (!p) continue;
      const key = getKey(p.envKeys); if (!key) { errors[name] = "no key"; continue; }
      try {
        const out = await p.call(messages, key);
        chosen = { ...out, provider: name };
        admin.from("ai_provider_status").update({
          last_success_at: new Date().toISOString(),
          success_count: (await admin.from("ai_provider_status").select("success_count").eq("provider", name).maybeSingle()).data?.success_count + 1 || 1,
        }).eq("provider", name).then(() => {});
        break;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors[name] = msg.slice(0, 200);
        admin.from("ai_provider_status").update({
          last_error: msg.slice(0, 500), last_failure_at: new Date().toISOString(),
        }).eq("provider", name).then(() => {});
      }
    }

    if (!chosen) {
      console.error("All providers failed", errors);
      return json(200, { fallback: true, message: FALLBACK_MSG, errors });
    }

    // 5) Persist
    let payload: any = { text: chosen.text, provider: chosen.provider, model: chosen.model };

    if (body.task_type === "summary" && body.subject && body.topic && body.subtopic) {
      const parsed = safeJSON(chosen.text);
      if (parsed) {
        const { data: saved } = await admin.from("zscribe_summaries").upsert({
          subject: body.subject, topic: body.topic, subtopic: body.subtopic,
          title: parsed.title || body.subtopic,
          short_summary: parsed.short_summary || "",
          key_definitions: parsed.key_definitions || [],
          must_know_points: parsed.must_know_points || [],
          exam_tips: parsed.exam_tips || [],
          common_mistakes: parsed.common_mistakes || [],
          quick_revision_checklist: parsed.quick_revision_checklist || [],
          syllabus_alignment_notes: parsed.syllabus_alignment_notes || null,
          generated_by_provider: chosen.provider, generated_by_model: chosen.model,
          status: "needs_review",
        }, { onConflict: "subject,topic,subtopic" }).select().maybeSingle();
        payload = { summary: saved };
      }
    } else if (body.task_type === "question" && body.subject && body.topic && body.subtopic) {
      const parsed = safeJSON(chosen.text);
      const qs = parsed?.questions || [];
      if (qs.length) {
        const rows = qs.map((q: any) => ({
          subject: body.subject, topic: body.topic, subtopic: body.subtopic,
          difficulty: q.difficulty || "medium",
          question_type: q.question_type || "short_answer",
          marks: q.marks || 1,
          question_text: q.question_text || "",
          model_answer: q.model_answer || null,
          marking_points: q.marking_points || [],
          accepted_keywords: q.accepted_keywords || [],
          explanation: q.explanation || null,
          common_mistakes: q.common_mistakes || [],
          exam_skill_tested: q.exam_skill_tested || null,
          generated_by_provider: chosen.provider, generated_by_model: chosen.model,
          status: "needs_review",
        }));
        const { data: saved } = await admin.from("zscribe_questions").insert(rows).select();
        payload = { questions: saved };
      }
    }

    // Cache + usage
    await admin.from("ai_cache_v2").upsert({
      cache_key: cacheKey, task_type: body.task_type,
      subject: body.subject, topic: body.topic, subtopic: body.subtopic,
      input_hash: inputHash, provider: chosen.provider, model: chosen.model,
      response: payload,
    }, { onConflict: "cache_key" });

    if (userId) {
      await admin.from("ai_usage").insert({
        user_id: userId, task_type: body.task_type,
        provider: chosen.provider, model: chosen.model,
        subject: body.subject, topic: body.topic, subtopic: body.subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
      });
    }

    return json(200, { source: "ai", provider: chosen.provider, ...payload });
  } catch (e) {
    console.error("router error", e);
    return json(200, { fallback: true, message: FALLBACK_MSG, error: e instanceof Error ? e.message : "unknown" });
  }
});
