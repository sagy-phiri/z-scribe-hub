// Self-improvement loop.
// 1) Runs auto_flag_assessments RPC (data-driven flagging from student attempts).
// 2) Picks assessments status='needs_revision', revision_count < 3, revises their
//    questions via AI using QA notes + attempt stats, then hands back to QA.
// Cheap; safe to call from orchestrator or cron.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const LOVABLE_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const MODEL = "google/gemini-2.5-flash";

async function ai(system: string, user: string): Promise<any> {
  const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": LOVABLE_KEY },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
    }),
  });
  if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  const t = d.choices?.[0]?.message?.content ?? "";
  try { return JSON.parse(t); } catch {
    const m = t.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
    throw new Error("bad JSON");
  }
}

async function reviseOne(admin: any, ao: any) {
  const [{ data: qs }, { data: qa }, { data: recentAttempts }] = await Promise.all([
    admin.from("assessment_questions").select("*").eq("assessment_id", ao.id).order("order_index"),
    admin.from("assessment_qa_results").select("check_name,passed,severity,details").eq("assessment_id", ao.id).order("created_at", { ascending: false }).limit(20),
    admin.from("assessment_attempts").select("percent,part_scores").eq("assessment_id", ao.id).order("created_at", { ascending: false }).limit(20),
  ]);

  const attemptSummary = {
    n: recentAttempts?.length ?? 0,
    avg: ao.avg_score,
    success_rate: ao.success_rate,
    hint: (ao.success_rate ?? 0) > 0.95 ? "too_easy" : (ao.success_rate ?? 1) < 0.25 ? "too_hard" : "mixed",
  };

  const sys = `You are a senior LGCSE Chief Examiner revising an existing assessment. Preserve the scenario and the number of parts. Improve clarity, mark scheme granularity, keyword coverage, and difficulty calibration based on the QA notes and observed student performance. Reply JSON ONLY.`;
  const usr = `Assessment:
${JSON.stringify({ scenario: ao.scenario, difficulty: ao.difficulty, total_marks: ao.total_marks }, null, 2)}

Current parts (keep same part_label + order):
${JSON.stringify(qs, null, 2)}

Latest QA verdict notes:
${JSON.stringify(qa ?? [], null, 2)}

Student performance:
${JSON.stringify(attemptSummary)}

Return: { "revised_parts": [ { "id": "<same id>", "question_text": "...", "marks": n, "mark_scheme": ["..."], "accepted_keywords": ["..."], "model_answer": "...", "common_mistakes": ["..."] } ], "difficulty": "easy|medium|hard", "revision_advice": "one-line student hint" }`;

  const out = await ai(sys, usr);
  const revised: any[] = Array.isArray(out.revised_parts) ? out.revised_parts : [];
  const byId = new Map(revised.map((r) => [r.id, r]));

  for (const q of qs ?? []) {
    const r = byId.get(q.id);
    if (!r) continue;
    await admin.from("assessment_questions").update({
      question_text: r.question_text ?? q.question_text,
      marks: Number(r.marks) || q.marks,
      mark_scheme: Array.isArray(r.mark_scheme) ? r.mark_scheme : q.mark_scheme,
      accepted_keywords: Array.isArray(r.accepted_keywords) ? r.accepted_keywords : q.accepted_keywords,
      model_answer: r.model_answer ?? q.model_answer,
      common_mistakes: Array.isArray(r.common_mistakes) ? r.common_mistakes : q.common_mistakes,
    }).eq("id", q.id);
  }

  const totalMarks = (qs ?? []).reduce((s: number, q: any) => {
    const r = byId.get(q.id);
    return s + (Number(r?.marks) || q.marks || 0);
  }, 0);

  await admin.from("assessment_objects").update({
    status: "pending_qa",
    difficulty: out.difficulty ?? ao.difficulty,
    revision_advice: out.revision_advice ?? ao.revision_advice,
    total_marks: totalMarks || ao.total_marks,
    revision_count: (ao.revision_count ?? 0) + 1,
    last_revised_at: new Date().toISOString(),
  }).eq("id", ao.id);

  // Enqueue a QA-only job so the engine re-approves it
  await admin.from("question_generation_jobs").insert({
    content_point_id: ao.content_point_id,
    subject: ao.subject,
    topic: ao.topic,
    subtopic: ao.subtopic,
    status: "pending",
    stage: "qa",
    priority: 1,
    payload: { assessment_id: ao.id, revised: true },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const body = req.body ? await req.json().catch(() => ({})) : {};
    const limit = Math.min(Math.max(body.limit ?? 2, 1), 5);

    // Data-driven flagging first (cheap, no AI).
    const { data: flagStats } = await admin.rpc("auto_flag_assessments");

    const { data: mode } = await admin.rpc("compute_ai_mode");
    if (mode !== "full") {
      return json(200, { ok: true, flag_stats: flagStats, skipped: `mode=${mode}` });
    }

    const { data: candidates } = await admin
      .from("assessment_objects")
      .select("*")
      .eq("status", "needs_revision")
      .lt("revision_count", 3)
      .is("retired_at", null)
      .order("updated_at", { ascending: true })
      .limit(limit);

    const results: any[] = [];
    for (const ao of candidates ?? []) {
      try {
        await reviseOne(admin, ao);
        results.push({ id: ao.id, ok: true, revision: (ao.revision_count ?? 0) + 1 });
      } catch (e) {
        results.push({ id: ao.id, ok: false, error: (e as Error).message });
      }
    }

    return json(200, { ok: true, flag_stats: flagStats, revised: results.length, results });
  } catch (e) {
    console.error(e);
    return json(500, { ok: false, error: (e as Error).message });
  }
});
