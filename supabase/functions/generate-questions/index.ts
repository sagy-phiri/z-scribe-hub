// generate-questions — uses multi-provider fallback chain.
// Caches in practice_questions (existing table) for back-compat.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function safeJSON(text: string): any | null {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1]); } catch {} }
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user } } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return json(401, { error: "Unauthorized" });

    const { subjectKey, topicId, subtopic } = await req.json();

    // DB-first: reuse existing questions if any
    const { data: existing } = await admin.from("practice_questions").select("*")
      .eq("subject_key", subjectKey).eq("topic_id", topicId).eq("subtopic", subtopic);
    if (existing && existing.length > 0) return json(200, { questions: existing });

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (settings?.ai_enabled === false) return json(200, { questions: [], fallback: true });

    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled");
    const enabledMap = new Map((statusRows ?? []).map((r) => [r.provider, r.enabled as boolean]));
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const messages = [
      { role: "system", content: `You are an expert LGCSE examiner creating ORIGINAL Z-Scribe practice questions based on knowledge of past LGCSE/ECoL papers and examiner reports (2018-2024). Do not copy past-paper wording verbatim. Reply with VALID JSON ONLY (no fences).` },
      { role: "user", content: `Generate 15 practice questions for "${subtopic}" (${topicId} topic, ${subjectKey} subject) in authentic LGCSE style.

Mix: 5 easy (1-2 marks), 5 medium (3-4 marks), 5 hard (5-8 marks).
Each item must include a realistic paper_reference (varied years 2018-2024) and examiner_notes covering common mistakes.

Return: { "questions": [ { "question_text":"...", "marks":N, "marking_scheme":["..."], "examiner_notes":"...", "paper_reference":"...", "difficulty":"easy|medium|hard" } ] }` },
    ];

    let result;
    try {
      result = await callWithFallback(messages, {
        priority: settings?.default_provider_priority ?? undefined,
        allowLovable, enabledMap,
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
      return json(200, { questions: [], fallback: true });
    }

    const parsed = safeJSON(result.text);
    const questions = parsed?.questions || [];
    const toInsert = questions.map((q: any) => ({
      subject_key: subjectKey, topic_id: topicId, subtopic,
      question_text: q.question_text,
      marks: q.marks || 1,
      marking_scheme: q.marking_scheme || [],
      examiner_notes: q.examiner_notes || null,
      paper_reference: q.paper_reference || `LGCSE ${subtopic} Practice`,
      difficulty: q.difficulty || "medium",
    }));

    const { data: inserted, error: insertErr } = await admin.from("practice_questions").insert(toInsert).select();
    if (insertErr) console.error("insert error", insertErr);

    await admin.from("ai_usage").insert({
      user_id: user.id, task_type: "question", provider: result.provider, model: result.model,
      subject: subjectKey, topic: topicId, subtopic, estimated_tokens: Math.ceil(result.text.length / 4),
    });

    return json(200, { questions: inserted || toInsert });
  } catch (e) {
    console.error("error", e);
    return json(500, { error: e instanceof Error ? e.message : "unknown" });
  }
});
