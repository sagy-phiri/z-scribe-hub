// Continuously running background orchestrator. Called by pg_cron every few minutes.
// Each tick:
//   1. Respect autonomous_engine_state.running + daily_job_budget.
//   2. Process a slice of syllabus_ingest_chunks (chunked ingestion).
//   3. Top up assessment jobs for the LOWEST-coverage objectives.
//   4. Advance a slice of question_generation_jobs through the assessment engine.
//   5. Update engine state.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { ollamaHealth } from "../_shared/ollama.ts";
import { geminiAvailable } from "../_shared/gemini.ts";
import { canRunAutonomous } from "../_shared/autonomy.ts";
import { generationScope } from "./target.ts";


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
    const body = await req.json().catch(() => ({}));
    const requestedSubject = typeof body.subject === "string" ? body.subject.trim() : "";
    const requestedTopic = typeof body.topic === "string" ? body.topic.trim() : "";
    const manual = Boolean(requestedTopic || body.force);
    const { data: state } = await admin.from("autonomous_engine_state").select("*").eq("id", 1).single();

    // Summaries autopilot rides on the scheduled tick (not self-chained hops). It uses its
    // own key and only advances running summary jobs, so it runs even if questions are paused.
    if (!body.chained && !requestedTopic) {
      const sum = canRunAutonomous(admin, "summaries").then(on => on ? call("batch-generate-summaries", { action: "tick" }) : undefined)
        .catch((e) => console.error("summaries tick failed", e));
      const vids = canRunAutonomous(admin, "videos").then(on => on ? call("find-videos", { action: "tick" }) : undefined)
        .catch((e) => console.error("videos tick failed", e));
      const figs = canRunAutonomous(admin, "diagrams").then(on => on ? call("generate-diagram", { batchMissingFigures: true, limit: 5 }) : undefined)
        .then(async (res: any) => {
          // Once no figures are missing, re-review existing ones and regenerate the bad ones.
          // call() returns { status, body }, so the count lives on res.body.processed.
          if (res?.body?.processed === 0) {
            await call("generate-diagram", { reviewExistingFigures: true, limit: 3 })
              .catch((e) => console.error("figure review tick failed", e));
          }
        })
        .catch((e) => console.error("figures tick failed", e));
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime?.waitUntil?.(Promise.all([sum, vids, figs]));
    }

    if ((!state?.running || !(await canRunAutonomous(admin, "questions"))) && !manual) return json(200, { ok: true, skipped: "paused", reason: state?.paused_reason });

    const health = await ollamaHealth();
    if (!health.ok && geminiAvailable()) {
      await admin.from("autonomous_engine_state").update({
        paused_reason: null,
        current_stage: "gemini_backup",
        updated_at: new Date().toISOString(),
      }).eq("id", 1);
    } else if (!health.ok) {
      // Keep `running` on so the cron tick acts as a reconnect watcher; the
      // self-chain stops because we return before triggering the next cycle.
      await admin.from("autonomous_engine_state").update({
        paused_reason: "Ollama unavailable — waiting to reconnect",
        current_stage: "waiting_for_ollama_connection",
        updated_at: new Date().toISOString(),
      }).eq("id", 1);
      return json(200, { ok: true, skipped: "ollama unavailable", reason: health.message, health });
    }

    // Display filters never pin the background engine to one subject.
    const subject = generationScope(requestedSubject, state.generation_target_subject);

    // Reset daily counter if new day
    const today = new Date().toISOString().slice(0, 10);
    const lastDay = state.updated_at?.slice(0, 10);
    let processed = state.jobs_processed_today ?? 0;
    if (lastDay !== today) processed = 0;


    const continuous = Boolean(state.continuous_generation);
    if (!continuous && processed >= state.daily_job_budget) {
      return json(200, { ok: true, skipped: "budget exhausted", processed });
    }

    const results: any[] = [];

    // The scheduled heartbeat handles ingestion; chained question ticks stay light.
    if (!body.chained) {
      const ingest = await call("ingest-syllabus-chunked", { action: "process", limit: 1 });
      results.push({ ingest: ingest.body });
    }

    const { data: enqueued, error: queueError } = await admin.rpc("enqueue_assessment_jobs", {
      p_subject: subject || null, p_topic: requestedTopic || null, p_limit: 6,
    });
    if (queueError) throw queueError;
    results.push({ enqueued });

    await admin.from("autonomous_engine_state").update({
      last_tick_at: new Date().toISOString(),
      jobs_processed_today: processed + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", 1);

    // Heavy AI work runs in the background so callers get an immediate response
    // (no 504s). One job per tick; the chain only continues after it finishes,
    // so ticks never overlap and pile up on the database or Ollama.
    const chain = continuous && state.running && !requestedTopic;
    const background = (async () => {
      const eng = await call("assessment-engine", { limit: 1, autonomous: !manual, ...(subject ? { subject } : {}), ...(requestedTopic ? { topic: requestedTopic } : {}) })
        .catch((e) => ({ status: 0, body: String(e) }));
      if (!chain) return;
      if (eng.body?.processed === 0 && !enqueued) {
        await admin.from("autonomous_engine_state").update({ current_stage: "idle", paused_reason: "Targets reached or another job is still running" }).eq("id", 1);
        return; // the scheduled heartbeat retries; never spin on an empty queue
      }
      if (continuous && Math.random() < 0.2) {
        await call("assessment-improve", { limit: 1 }).catch(() => {});
      }
      // Back off harder after a failure (timeout / rate limit).
      const failed = eng.status !== 200 || eng.body?.ok === false || eng.body?.results?.some((r: any) => r.error);
      await new Promise((r) => setTimeout(r, failed ? 30000 : 5000));
      const { data: s2 } = await admin.from("autonomous_engine_state").select("running, continuous_generation").eq("id", 1).single();
      if (!s2?.running || !s2?.continuous_generation || !(await canRunAutonomous(admin, "questions"))) return;
      await fetch(`${SUPABASE_URL}/functions/v1/autonomous-orchestrator`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
        body: JSON.stringify({ chained: true }),
      }).catch((e) => console.error("chain failed", e));
    })();
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(background);

    return json(200, { ok: true, subject: subject || "all", processed: processed + 1, chained: chain, queued: true, results });

  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
