/// <reference lib="deno.ns" />
// Batch summary dispatcher. Only fills subtopics that have no row in zscribe_summaries yet.
// Actions:
//   start { subject, items: [{topic, subtopic}] } -> creates job, queues missing items
//   run   { job_id }                              -> processes a bounded batch (BATCH_SIZE)
//   pause / resume { job_id }
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const BATCH_SIZE = 1;
const MAX_CHAIN = 5000; // enough for a full all-subject pass at one summary per second
const LEASE_MS = 5 * 60 * 1000;

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    subject: z.string().min(1).max(100),
    subject_key: z.string().min(1).max(100),
    items: z.array(z.object({ topic: z.string().min(1).max(200), subtopic: z.string().min(1).max(300) })).min(1).max(500),
  }),
  z.object({ action: z.enum(["run", "pause", "resume"]), job_id: z.string().uuid() }),
]);
import { canRunAutonomous } from "../_shared/autonomy.ts";
import { callWithFallback, type ProviderResult } from "../_shared/ai-providers.ts";
const Tick = z.object({ action: z.literal("tick"), depth: z.number().int().min(0).max(5000).optional() });

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

class HaltError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const ARRAY_FIELDS = [
  "simple_explanation", "must_know_points", "key_definitions", "exam_keywords", "worked_examples",
  "formulas", "equations", "common_mistakes", "exam_tips", "memory_tricks", "real_life_uses",
  "career_connections", "say_this_not_that", "pros_cons", "active_recall", "mini_practice",
  "quick_recap", "quick_revision_checklist",
] as const;

function prompt(subject: string, topic: string, subtopic: string, syllabusPoints: string[]) {
  return `Hi! Please write a revision summary for LGCSE students.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Official syllabus content points to cover:
${syllabusPoints.length ? syllabusPoints.map((point, index) => `${index + 1}. ${point}`).join("\n") : "Use the official LGCSE scope for this named subtopic."}

Write it like a friendly, expert teacher. Use simple, clear language at LGCSE level and make sure every fact is accurate for ${subject}.

Please include these sections, in this order:

1. Title – a short, clear title for the subtopic.
2. Hook – 1 or 2 exciting sentences that make the student want to read on.
3. Big Idea – the one main thing to understand, in a single sentence.
4. Short Summary – 3 to 5 sentences covering the whole subtopic.
5. Simple Explanation – 3 to 6 short parts, each with a heading and a paragraph. You may use **bold** for key words.
6. Must-Know Points – the key facts a student must remember.
7. Key Definitions – important terms with their meanings.
8. Real-Life Uses – where this shows up in everyday life (a title and a description each).
9. Career Connections – jobs that use this, and why.
10. Exam Keywords – the words examiners love to see.
11. Say This, Not That – a weak phrase, the better phrase, and why the better one scores marks.
12. Common Mistakes – mistakes students often make.
13. Memory Tricks – mnemonics or tricks, with a short explanation.
14. Active Recall – quick questions with answers.
15. Mini Practice – 2 or 3 exam-style questions with marks, a model answer and marking points.
16. Quick Recap – things to remember, words to use, and one thing to avoid.
17. Exam Tips and a Quick Revision Checklist.
18. Formulas, Equations and Worked Examples – only if this subtopic has them.
19. Listen Script – a friendly spoken version of about 150 words.

Reply with ONLY a JSON object using exactly this layout:
{
 "title": "", "hook": "", "big_idea": "", "short_summary": "",
 "simple_explanation": [{"heading": "", "body": ""}],
 "must_know_points": [""],
 "key_definitions": [{"term": "", "definition": ""}],
 "real_life_uses": [{"title": "", "description": ""}],
 "career_connections": [{"career": "", "why": ""}],
 "exam_keywords": [""],
 "say_this_not_that": [{"dont_say": "", "say_instead": "", "why_it_scores": ""}],
 "common_mistakes": [""],
 "memory_tricks": [{"type": "mnemonic", "trick": "", "explanation": ""}],
 "active_recall": [{"prompt": "", "answer": ""}],
 "mini_practice": [{"question": "", "marks": 2, "model_answer": "", "marking_points": [""]}],
 "quick_recap": {"remember": [""], "use_these_words": [""], "avoid": ""},
 "exam_tips": [""], "quick_revision_checklist": [""],
 "formulas": [{"name": "", "formula": "", "meaning": ""}],
 "equations": [{"name": "", "equation": ""}],
 "worked_examples": [{"question": "", "solution": ""}],
 "pros_cons": [],
 "listen_script": "",
 "difficulty_level": "core", "read_time_minutes": 5,
 "syllabus_alignment_notes": ""
}

Thank you!`;
}

function parseJson(text: string): any {
  const t = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  try { return JSON.parse(t); } catch { /* */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* */ } }
  return null;
}

async function recordProviderStatus(db: any, provider: string, success: boolean, error?: string) {
  const message = (error || "").toLowerCase();
  try {
    const result = success
      ? await db.rpc("record_provider_success", { p_provider: provider })
      : await db.rpc("record_provider_failure", {
        p_provider: provider,
        p_error: error || "error",
        p_rate_limited: message.includes("429") || message.includes("rate") || message.includes("quota") || message.includes("limit"),
        p_balance_issue: message.includes("402") || message.includes("balance") || message.includes("credit") || message.includes("billing") || message.includes("insufficient"),
      });
    if (result.error) console.error("Provider status RPC failed:", result.error.message);
  } catch (error) {
    console.error("Provider status RPC failed:", error);
  }
}

async function generate(db: any, subject: string, topic: string, subtopic: string, syllabusPoints: string[], onOutput?: (t: string) => void) {
  let result: ProviderResult;
  try {
    result = await callWithFallback([
      {
        role: "system",
        content: "You are an expert LGCSE teacher. Reply with valid JSON only. Write mathematical and scientific notation in clear LaTeX wrapped in $...$, and never use programming notation for student formulas.",
      },
      { role: "user", content: prompt(subject, topic, subtopic, syllabusPoints) },
    ], {
      functionName: "batch-generate-summaries",
      json: true,
      maxTokens: 4096,
      recordStatus: (provider, success, error) => {
        void recordProviderStatus(db, provider, success, error);
      },
    });
  } catch (error) {
    if ((error as Error & { code?: string }).code === "AI_PROVIDER_UNAVAILABLE") {
      throw new HaltError(503, (error as Error).message);
    }
    throw error;
  }

  onOutput?.(result.text);
  const out = parseJson(result.text);
  if (!out || !out.short_summary) throw new Error("AI returned an incomplete summary.");
  const row: Record<string, unknown> = {
    subject, topic, subtopic,
    title: String(out.title || subtopic),
    hook: out.hook ?? null, big_idea: out.big_idea ?? null,
    short_summary: String(out.short_summary),
    listen_script: out.listen_script ?? null,
    difficulty_level: out.difficulty_level ?? null,
    read_time_minutes: Number.isFinite(Number(out.read_time_minutes)) ? Math.round(Number(out.read_time_minutes)) : null,
    syllabus_alignment_notes: out.syllabus_alignment_notes ?? null,
    status: "needs_review",
    generated_by_provider: result.provider,
    generated_by_model: result.model,
  };
  for (const f of ARRAY_FIELDS) row[f] = Array.isArray(out[f]) ? out[f] : [];
  if (out.quick_recap && typeof out.quick_recap === "object") row.quick_recap = out.quick_recap;
  return row;
}

// deno-lint-ignore no-explicit-any
async function runJob(db: any, job: any) {
    if (!(await canRunAutonomous(db, "summaries"))) return { status: "paused", processed: 0 };
    // run: paused-state guard
    if (job.status !== "running") return { status: job.status, processed: 0 };

    // single-flight lease on the job
    const now = Date.now();
    const lease = (job.options as any)?.lease_until ? Date.parse((job.options as any).lease_until) : 0;
    if (lease > now) return { status: "busy", processed: 0 };
    const leaseOpts = { ...(job.options as any), lease_until: new Date(now + LEASE_MS).toISOString() };
    const { data: got } = await db.from("batch_generation_jobs").update({ options: leaseOpts, updated_at: new Date().toISOString() })
      .eq("id", job.id).eq("updated_at", job.updated_at).select("id");
    if (!got?.length) return { status: "busy", processed: 0 };

    const { data: batch } = await db.from("batch_generation_items").select("*")
      .eq("job_id", job.id).eq("status", "pending").order("created_at").limit(BATCH_SIZE);

    let generated = 0, failed = 0, skipped = 0;
    let halt: HaltError | null = null;
    for (const item of batch ?? []) {
      const { data: fresh } = await db.from("batch_generation_jobs").select("status").eq("id", job.id).single();
      if (fresh?.status !== "running" || !(await canRunAutonomous(db, "summaries"))) break;
      const { data: exists } = await db.from("zscribe_summaries").select("id")
        .eq("subject", item.subject).eq("topic", item.topic).eq("subtopic", item.subtopic).maybeSingle();
      if (exists) {
        skipped++;
        await db.from("batch_generation_items").update({ status: "skipped" }).eq("id", item.id);
        continue;
      }
      const subjectKey = String(job.options?.subject_key || "");
      const { data: syllabusRows } = subjectKey ? await db.from("syllabus_content_points")
        .select("content_point_text").eq("subject_key", subjectKey).eq("is_active", true).eq("subtopic", item.subtopic)
        .order("sort_order").limit(30) : { data: [] };
      const syllabusPoints = (syllabusRows ?? []).map((row: any) => String(row.content_point_text || "").trim()).filter(Boolean);
      const humanPrompt = prompt(item.subject, item.topic, item.subtopic, syllabusPoints);
      let output = "";
       await db.from("batch_generation_items").update({
         status: "running", started_at: new Date().toISOString(), output: null,
         attempts: Number(item.attempts || 0) + 1,
         prompt: humanPrompt,
      }).eq("id", item.id);
      try {
        const row = await generate(db, item.subject, item.topic, item.subtopic, syllabusPoints, (t) => { output = t; });
        const { data: ins, error } = await db.from("zscribe_summaries").insert({ ...row, created_by: job.created_by }).select("id").single();
        if (error) throw new Error(error.message);
        generated++;
        await db.from("batch_generation_items").update({ status: "completed", error_message: null, output, summary_id: ins.id }).eq("id", item.id);
      } catch (e) {
        if (e instanceof HaltError) {
          halt = e;
          await db.from("batch_generation_items").update({ status: "pending", output: output || null, error_message: e.message.slice(0, 500) }).eq("id", item.id);
          break;
        }
         const attempts = Number(item.attempts || 0) + 1;
         const retry = attempts < 3;
         if (!retry) failed++;
         await db.from("batch_generation_items").update({ status: retry ? "pending" : "failed", output: output || null, error_message: String((e as Error).message).slice(0, 500) }).eq("id", item.id);
      }
    }

    const { count: remaining } = await db.from("batch_generation_items").select("id", { count: "exact", head: true })
      .eq("job_id", job.id).eq("status", "pending");
     const { count: terminalFailures } = await db.from("batch_generation_items").select("id", { count: "exact", head: true })
       .eq("job_id", job.id).eq("status", "failed");
     const status = halt ? "paused" : remaining ? "running" : terminalFailures ? "completed_with_failures" : "completed";
    await db.from("batch_generation_jobs").update({
      status, updated_at: new Date().toISOString(),
      generated_count: job.generated_count + generated,
      failed_count: job.failed_count + failed,
      skipped_count: job.skipped_count + skipped,
      options: { ...leaseOpts, lease_until: null, paused_reason: halt ? halt.message : null },
    }).eq("id", job.id).eq("status", "running");

    return { job_id: job.id, subject: job.subject, status, processed: generated + failed + skipped, remaining: remaining ?? 0, paused_reason: halt?.message ?? null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const raw = await req.json().catch(() => ({}));

    // Autopilot tick (called by the scheduler every few minutes): advances ONE
    // running summaries job by a bounded batch. Paused jobs are never touched.
    if (Tick.safeParse(raw).success) {
      const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      if (!(await canRunAutonomous(db, "summaries"))) return json(200, { status: "paused", processed: 0 });
      const { data: job } = await db.from("batch_generation_jobs").select("*")
        .eq("job_type", "summaries").eq("status", "running")
        .order("updated_at", { ascending: true }).limit(1).maybeSingle();
      if (!job) return json(200, { status: "idle" });
      const depth0 = Tick.parse(raw).depth ?? 0;
      if (depth0 === 0) {
        // Scheduler tick: only (re)start a chain if none is alive (no item started in the last 3 min).
        const { count: alive } = await db.from("batch_generation_items").select("id", { count: "exact", head: true })
           .eq("item_type", "summary").eq("status", "running").gte("started_at", new Date(Date.now() - 180_000).toISOString());
        if (alive) return json(200, { status: "chain_alive" });
      }
      const result: any = await runJob(db, job);
      const depth = Tick.parse(raw).depth ?? 0;
      // Continuous mode: chain the next tick (1s cooldown) while running jobs remain.
      // Stops on halt, when idle, when busy (another chain owns the lease) or at MAX_CHAIN.
      if (!result.paused_reason && result.status !== "busy" && depth < MAX_CHAIN) {
        const next = (async () => {
          await new Promise((r) => setTimeout(r, 1000));
          const { count } = await db.from("batch_generation_jobs").select("id", { count: "exact", head: true })
            .eq("job_type", "summaries").eq("status", "running");
          if (!count || !(await canRunAutonomous(db, "summaries"))) return;
          const r = await fetch(`${url}/functions/v1/batch-generate-summaries`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
            body: JSON.stringify({ action: "tick", depth: depth + 1 }),
          });
          if (!r.ok) console.error("summaries chain failed", r.status, await r.text());
        })();
        // deno-lint-ignore no-explicit-any
        (globalThis as any).EdgeRuntime?.waitUntil?.(next);
      }
      return json(200, result);
    }

    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser(auth.replace("Bearer ", ""));
    if (!user) return json(401, { error: "Please sign in again." });

    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const [{ data: sa }, { data: perm }] = await Promise.all([
      db.rpc("is_super_admin", { _user_id: user.id }),
      db.rpc("has_permission", { _user_id: user.id, _permission: "subject_builder.generate" }),
    ]);
    if (!sa && !perm) return json(403, { error: "You don't have permission to generate content." });

    const parsed = Body.safeParse(raw);
    if (!parsed.success) return json(400, { error: "Invalid request.", details: parsed.error.flatten().fieldErrors });
    const body = parsed.data;

    if (body.action === "start") {
      const { data: existing } = await db.from("zscribe_summaries").select("topic, subtopic").eq("subject", body.subject);
      const have = new Set((existing ?? []).map((r: any) => `${r.topic}||${r.subtopic}`));
      const uniq = new Map(body.items.map((i) => [`${i.topic}||${i.subtopic}`, i]));
      const missing = [...uniq.entries()].filter(([k]) => !have.has(k)).map(([, v]) => v);
      const skipped = uniq.size - missing.length;
      if (!missing.length) return json(200, { job: null, message: "Every subtopic already has a summary." });

      // Old terminal failures must not remain visible after replacement work is queued.
      await db.from("batch_generation_items").update({ status: "superseded" })
        .eq("item_type", "summary").eq("subject", body.subject).eq("status", "failed");

      const { data: job, error } = await db.from("batch_generation_jobs").insert({
        job_type: "summaries", subject: body.subject, created_by: user.id, status: "running",
        total_count: uniq.size, skipped_count: skipped, options: { provider: "ai-router", subject_key: body.subject_key },
      }).select().single();
      if (error) throw error;
      const { error: iErr } = await db.from("batch_generation_items").insert(
        missing.map((m) => ({ job_id: job.id, item_type: "summary", subject: body.subject, topic: m.topic, subtopic: m.subtopic, status: "pending" })),
      );
      if (iErr) throw iErr;
      return json(200, { job, queued: missing.length, skipped });
    }

    const { data: job } = await db.from("batch_generation_jobs").select("*").eq("id", body.job_id).maybeSingle();
    if (!job) return json(404, { error: "Job not found." });

    if (body.action === "pause" || body.action === "resume") {
      const status = body.action === "pause" ? "paused" : "running";
      const options = { ...(job.options as any), paused_reason: body.action === "pause" ? "Paused by admin" : null };
      await db.from("batch_generation_jobs").update({ status, options }).eq("id", job.id);
      return json(200, { status });
    }

    return json(200, await runJob(db, job));
  } catch (e) {
    console.error("batch-generate-summaries error", e);
    return json(500, { error: "Something went wrong while generating summaries. Please try again." });
  }
});
