// Z-Scribe AI Router — single entry point for all AI text generation.
// Flow: DB content → cache → quota → provider chain → save → return.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, type ChatMsg } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_MSG =
  "This content is not available yet. Z-Scribe is preparing it. You can still practise questions, view other topics, or try again later.";

type TaskType = "summary" | "question" | "explanation" | "hint" | "marking_feedback" | "chat";

interface RouterBody {
  task_type: TaskType;
  subject?: string; topic?: string; subtopic?: string;
  input?: string;
  messages?: ChatMsg[];
  difficulty?: string;
  count?: number;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildPrompt(body: RouterBody): ChatMsg[] {
  const { task_type, subject, topic, subtopic, input, difficulty, count } = body;
  if (body.messages?.length) return body.messages;

  if (task_type === "summary") {
    return [
      { role: "system", content: `You are an expert LGCSE tutor. Write ORIGINAL Z-Scribe study notes — never copy ECoL past-paper text verbatim. Syllabus-aligned, exam-focused, concise but complete. Reply with VALID JSON ONLY (no markdown fences) matching the exact schema requested.` },
      { role: "user", content: `Create a Z-Scribe summary for subtopic "${subtopic}" (topic: ${topic}, subject: ${subject}).

Return JSON with EXACTLY these keys:
{
  "title": "short student-friendly title",
  "short_summary": "1-3 paragraph explanation",
  "key_definitions": [{"term":"...","definition":"..."}],
  "must_know_points": ["..."],
  "exam_tips": ["..."],
  "common_mistakes": ["..."],
  "quick_revision_checklist": ["..."],
  "syllabus_alignment_notes": "short LGCSE syllabus tie-in"
}
Rules: 4-8 items per array. Original wording. Exam-focused.` },
    ];
  }

  if (task_type === "question") {
    return [
      { role: "system", content: `You are an LGCSE examiner. Generate ORIGINAL practice questions (do not copy past papers). Reply with VALID JSON ONLY.` },
      { role: "user", content: `Generate ${count || 5} ${difficulty || "mixed-difficulty"} question(s) for "${subtopic}" (${topic}, ${subject}).

Return JSON: { "questions": [ { "difficulty":"easy|medium|hard", "question_type":"short_answer|structured|essay", "marks":1, "question_text":"...", "model_answer":"...", "marking_points":["..."], "accepted_keywords":["..."], "explanation":"...", "common_mistakes":["..."], "exam_skill_tested":"..." } ] }` },
    ];
  }

  return [
    { role: "system", content: `You are a friendly LGCSE tutor. Be concise, clear, exam-focused.` },
    { role: "user", content: input || "Help me with this." },
  ];
}

function safeJSON(text: string): any | null {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1]); } catch {} }
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isAdmin = false;
    if (authHeader) {
      const { data } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
      userId = data.user?.id ?? null;
      if (userId) {
        const { data: r } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
        isAdmin = !!r;
      }
    }

    const body = (await req.json()) as RouterBody;
    if (!body?.task_type) return json(400, { error: "task_type required" });

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (settings?.ai_enabled === false) return json(200, { fallback: true, message: FALLBACK_MSG });

    // DB-first
    if (body.task_type === "summary" && body.subject && body.topic && body.subtopic) {
      const { data: existing } = await admin.from("zscribe_summaries").select("*")
        .eq("subject", body.subject).eq("topic", body.topic).eq("subtopic", body.subtopic).maybeSingle();
      if (existing) return json(200, { source: "db", summary: existing });
    }
    if (body.task_type === "question" && body.subject && body.topic && body.subtopic) {
      const { data: existing } = await admin.from("zscribe_questions").select("*")
        .eq("subject", body.subject).eq("topic", body.topic).eq("subtopic", body.subtopic).eq("status", "approved").limit(body.count || 5);
      if (existing && existing.length >= (body.count || 5)) return json(200, { source: "db", questions: existing });
    }

    // Cache
    const inputHash = await sha256(JSON.stringify({
      t: body.task_type, s: body.subject, tp: body.topic, st: body.subtopic,
      i: body.input, d: body.difficulty, c: body.count, m: body.messages,
    }));
    const cacheKey = `${body.task_type}:${inputHash}`;
    const { data: cached } = await admin.from("ai_cache_v2").select("response").eq("cache_key", cacheKey).maybeSingle();
    if (cached?.response) return json(200, { source: "cache", ...(cached.response as any) });

    // Quota
    if (userId) {
      const limit = isAdmin ? (settings?.admin_daily_text_limit ?? 100) : (settings?.free_daily_text_limit ?? 3);
      const since = new Date(); since.setHours(0, 0, 0, 0);
      const { count } = await admin.from("ai_usage").select("*", { count: "exact", head: true })
        .eq("user_id", userId).gte("created_at", since.toISOString());
      if ((count ?? 0) >= limit) {
        return json(200, { fallback: true, message: "You've used today's AI help. You can still study saved summaries and questions." });
      }
    }

    // Provider chain
    const priority: string[] = settings?.default_provider_priority ?? undefined;
    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled");
    const enabledMap = new Map((statusRows ?? []).map((r) => [r.provider, r.enabled as boolean]));
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;
    try {
      chosen = await callWithFallback(buildPrompt(body), {
        priority, allowLovable, enabledMap,
        recordStatus: (provider, success, error) => {
          admin.from("ai_provider_status").update(
            success
              ? { last_success_at: new Date().toISOString() }
              : { last_error: error?.slice(0, 500) || "error", last_failure_at: new Date().toISOString() },
          ).eq("provider", provider).then(() => {});
        },
      });
    } catch (e) {
      console.error("all providers failed", e);
      return json(200, { fallback: true, message: FALLBACK_MSG });
    }

    // Persist structured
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
