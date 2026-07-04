// Continuously running background orchestrator. Called by pg_cron every few minutes.
// Each tick:
//   1. Respect autonomous_engine_state.running + daily_job_budget.
//   2. Process a slice of syllabus_ingest_chunks (chunked ingestion).
//   3. Top up assessment jobs for the LOWEST-coverage objectives.
//   4. Advance a slice of question_generation_jobs through the assessment engine.
//   5. Update engine state.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function call(fn: string, body: any) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
    const { data: state } = await admin.from("autonomous_engine_state").select("*").eq("id", 1).single();
    if (!state?.running) return json(200, { ok: true, skipped: "paused", reason: state?.paused_reason });

    // Reset daily counter if new day
    const today = new Date().toISOString().slice(0, 10);
    const lastDay = state.updated_at?.slice(0, 10);
    let processed = state.jobs_processed_today ?? 0;
    if (lastDay !== today) processed = 0;

    if (processed >= state.daily_job_budget) {
      return json(200, { ok: true, skipped: "budget exhausted", processed });
    }

    const results: any[] = [];

    // 1) Ingestion tick
    const ingest = await call("ingest-syllabus-chunked", { action: "process", limit: 1 });
    results.push({ ingest: ingest.body });
    processed += 1;

    // 2) Coverage top-up: for the 3 lowest-coverage objectives, ensure at least one blueprint job pending
    const { data: needy } = await admin.rpc("compute_ai_mode"); // ensure mode check consistent
    if (needy === "full" && processed < state.daily_job_budget) {
      const { data: lowCov } = await admin
        .from("syllabus_content_points")
        .select("id, subject_key, topic_id, subtopic, syllabus_coverage:syllabus_coverage!left(approved_count, coverage_score)")
        .limit(200);
      const under = (lowCov ?? [])
        .filter((r: any) => (r.syllabus_coverage?.approved_count ?? 0) < 3)
        .slice(0, 3);
      for (const cp of under) {
        // Skip if a job already pending for this content point
        const { data: existing } = await admin.from("question_generation_jobs")
          .select("id").eq("content_point_id", cp.id).in("status", ["pending", "running"]).limit(1);
        if (existing?.length) continue;
        await admin.from("question_generation_jobs").insert({
          content_point_id: cp.id, subject: cp.subject_key, topic: cp.topic_id,
          subtopic: cp.subtopic, target_count: 1, stage: "blueprint", priority: 50,
        });
      }
    }

    // 3) Assessment engine tick — process up to 2 jobs per tick (each Gemini call takes seconds)
    const eng = await call("assessment-engine", { limit: 2 });
    results.push({ engine: eng.body });
    processed += 2;

    // 4) Self-improvement tick — revise flagged assessments (data-driven + AI)
    if (processed < state.daily_job_budget) {
      const imp = await call("assessment-improve", { limit: 1 });
      results.push({ improve: imp.body });
      processed += 1;
    }

    await admin.from("autonomous_engine_state").update({
      last_tick_at: new Date().toISOString(),
      jobs_processed_today: processed,
      updated_at: new Date().toISOString(),
    }).eq("id", 1);

    return json(200, { ok: true, processed, results });
  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
