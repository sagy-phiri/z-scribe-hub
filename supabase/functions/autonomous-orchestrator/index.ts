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
import { pickNextSubjectJob } from "../_shared/autonomous-queue.ts";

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
      const sum = call("batch-generate-summaries", { action: "tick" })
        .catch((e) => console.error("summaries tick failed", e));
      const vids = call("find-videos", { action: "tick" })
        .catch((e) => console.error("videos tick failed", e));
      const figs = call("generate-diagram", { batchMissingFigures: true, limit: 5 })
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

    if (!state?.running && !manual) return json(200, { ok: true, skipped: "paused", reason: state?.paused_reason });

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

    const { data: pendingJobs } = await admin
      .from("question_generation_jobs")
      .select("id, subject, created_at, priority")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(200);

    const selectedQueueSubject = pickNextSubjectJob((pendingJobs ?? []).map((job: any) => ({
      id: String(job.id),
      subject: String(job.subject ?? "unknown"),
      created_at: String(job.created_at ?? new Date().toISOString()),
      priority: Number(job.priority ?? 0),
    })))?.subject ?? "";

    const configured = (state.autonomous_subject_key ?? "__ALL__") as string;

    // Subject selection: an explicit request wins, otherwise rotate across every
    // subject that has active syllabus content points (all subjects, not just Biology).
    let subject = requestedSubject && requestedSubject !== "__ALL__"
      ? requestedSubject
      : selectedQueueSubject || (configured !== "__ALL__" ? configured : "");
    let rotationIndex = state.rotation_index ?? 0;
    if (!subject) {
      if (configured && configured !== "__ALL__") {
        subject = configured;
      } else {
        const { data: cps } = await admin
          .from("syllabus_content_points")
          .select("subject_key")
          .eq("is_active", true)
          .limit(5000);
        const allSubjects = Array.from(new Set((cps ?? []).map((r: any) => r.subject_key).filter(Boolean))).sort();
        if (allSubjects.length) {
          rotationIndex = (rotationIndex + 1) % allSubjects.length;
          subject = allSubjects[rotationIndex];
        }
      }
    }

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

    // 1) Ingestion tick
    const ingest = await call("ingest-syllabus-chunked", { action: "process", limit: 1 });
    results.push({ ingest: ingest.body });
    processed += 1;

    // 2) Coverage top-up: weighted prioritisation — pick objectives with the lowest
    //    coverage_score first, then lowest approved_count, then oldest updated coverage.
    //    Priority score inversely proportional to coverage so scarce topics jump the queue.
    // Skip the expensive top-up scan when the queue already has plenty of work.
    const queueFull = (pendingJobs?.length ?? 0) >= 30 && !requestedTopic;
    const { data: needy } = queueFull ? { data: "skip" } : await admin.rpc("compute_ai_mode");
    if (needy === "full" && (continuous || processed < state.daily_job_budget)) {
      let cpQuery = admin
        .from("syllabus_content_points")
        .select("id, subject_key, topic_id, subtopic, coverage_target, syllabus_coverage:syllabus_coverage!left(approved_count, coverage_score, updated_at)")
        .eq("is_active", true);
      if (subject) cpQuery = cpQuery.eq("subject_key", subject);
      if (requestedTopic) cpQuery = cpQuery.eq("topic_id", requestedTopic);
      const { data: lowCov } = await cpQuery.limit(400);

      // Skip objectives that already have an open job.
      const ids = (lowCov ?? []).map((r: any) => r.id);
      const openSet = new Set<string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data: open } = await admin.from("question_generation_jobs")
          .select("content_point_id").in("content_point_id", ids.slice(i, i + 200)).in("status", ["pending", "running", "processing"]);
        (open ?? []).forEach((o: any) => openSet.add(o.content_point_id));
      }

      const byTopic = new Map<string, any[]>();
      for (const r of lowCov ?? []) {
        const cov = Array.isArray(r.syllabus_coverage) ? r.syllabus_coverage[0] : r.syllabus_coverage;
        const approved = cov?.approved_count ?? 0;
        const target = r.coverage_target ?? 3;
        if (approved >= target || openSet.has(r.id)) continue;
        const c = Number(cov?.coverage_score ?? 0);
        const weight = (1 - c) * 100 + Math.max(0, target - approved) * 20;
        const key = `${r.subject_key}::${r.topic_id}`;
        const arr = byTopic.get(key) ?? [];
        arr.push({ ...r, approved, cov: c, weight });
        byTopic.set(key, arr);
      }
      const topicQueues = Array.from(byTopic.values()).map((arr) =>
        arr.sort((a, b) => b.weight - a.weight || a.approved - b.approved));
      topicQueues.sort((a, b) => b[0].weight - a[0].weight || Math.random() - 0.5);

      const picks: any[] = [];
      const want = requestedTopic ? 3 : 6;
      while (picks.length < want && topicQueues.some((q) => q.length)) {
        for (const q of topicQueues) {
          if (picks.length >= want) break;
          const next = q.shift();
          if (next) picks.push(next);
        }
      }
      if (picks.length) {
        await admin.from("question_generation_jobs").insert(picks.map((cp) => ({
          content_point_id: cp.id, subject: cp.subject_key, topic: cp.topic_id,
          subtopic: cp.subtopic, target_count: 1, stage: "blueprint",
          priority: Math.min(100, Math.max(1, Math.round(cp.weight / 2))) + (requestedTopic ? 50 : 0),
        })));
      }
      results.push({ enqueued: picks.map((p) => `${p.topic_id}/${p.subtopic}`) });
    }

    await admin.from("autonomous_engine_state").update({
      last_tick_at: new Date().toISOString(),
      jobs_processed_today: processed + 1,
      rotation_index: rotationIndex,
      updated_at: new Date().toISOString(),
    }).eq("id", 1);

    // Heavy AI work runs in the background so callers get an immediate response
    // (no 504s). One job per tick; the chain only continues after it finishes,
    // so ticks never overlap and pile up on the database or Ollama.
    const chain = continuous && state.running && !requestedTopic;
    const background = (async () => {
      const eng = await call("assessment-engine", { limit: 1, ...(subject ? { subject } : {}), ...(requestedTopic ? { topic: requestedTopic } : {}) })
        .catch((e) => ({ status: 0, body: String(e) }));
      if (!chain) return;
      if (continuous && Math.random() < 0.2) {
        await call("assessment-improve", { limit: 1 }).catch(() => {});
      }
      // Back off harder after a failure (timeout / rate limit).
      const failed = eng.status !== 200;
      await new Promise((r) => setTimeout(r, failed ? 30000 : 5000));
      const { data: s2 } = await admin.from("autonomous_engine_state").select("running, continuous_generation").eq("id", 1).single();
      if (!s2?.running || !s2?.continuous_generation) return;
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
