// Autonomous examiner engine: pops N pending question_generation_jobs and
// generates exam-board level questions per content point via Gemini, saving
// them to zscribe_questions. Safe to run repeatedly via pg_cron.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

import { callJsonWithFallback } from "../_shared/ai-providers.ts";
const MODEL = "configured provider";
const BATCH = 5; // jobs per run — keep small to protect global quota

const SYSTEM = `You are a senior LGCSE examiner writing ORIGINAL practice
questions. Each question must be exam-board quality: unambiguous, syllabus
aligned, and paired with a rigorous mark scheme. Use LGCSE command words
correctly. Reply with VALID JSON ONLY.`;

function prompt(cp: any) {
  return `Content point:
- Subject: ${cp.subject}
- Topic: ${cp.topic_name}
- Subtopic: ${cp.subtopic}
- Objective: ${cp.objective_text}
- Command word (target): ${cp.command_word ?? "any"}
- Skill type: ${cp.skill_type ?? "any"}
- Vocabulary students should use: ${JSON.stringify(cp.vocabulary ?? [])}
- Tier: ${cp.tier ?? "core"} • Paper: ${cp.paper ?? "any"}

Write 3 ORIGINAL practice questions aimed at this objective:
1 easy (1-2 marks), 1 medium (2-4 marks), 1 hard (4-6 marks or scenario-based).

Return JSON: { "questions": [ {
  "difficulty": "easy|medium|hard",
  "question_type": "short_answer|structured|essay",
  "marks": 1,
  "question_text": "...",
  "model_answer": "clean mark-scheme prose",
  "marking_points": ["numbered marking points"],
  "accepted_keywords": ["biology/physics/chem synonyms accepted"],
  "explanation": "why the answer is what it is",
  "common_mistakes": ["typical student error"],
  "exam_skill_tested": "one-line"
} ] }`;
}

async function callGemini(userPrompt: string): Promise<any> {
  return await callJsonWithFallback(SYSTEM, userPrompt, { functionName: "examiner-engine" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    // Mode gate — respect AI mode + quotas at engine level
    const { data: mode } = await admin.rpc("compute_ai_mode");
    if (mode !== "full") return json(200, { ok: true, skipped: true, reason: `mode=${mode}` });

    const { data: jobs } = await admin.from("question_generation_jobs")
      .select("*, cp:syllabus_content_points!inner(*)")
      .eq("status", "pending").limit(BATCH);

    if (!jobs?.length) return json(200, { ok: true, processed: 0 });

    let done = 0, failed = 0;
    for (const job of jobs) {
      await admin.from("question_generation_jobs").update({ status: "running", attempts: job.attempts + 1, last_run_at: new Date().toISOString() }).eq("id", job.id);
      const cp = job.cp;
      try {
        const parsed = await callGemini(prompt({ ...cp, subject: job.subject }));
        const qs = Array.isArray(parsed?.questions) ? parsed.questions : [];
        if (!qs.length) throw new Error("no questions returned");

        const rows = qs.map((q: any) => ({
          subject: job.subject,
          topic: job.topic,
          subtopic: job.subtopic,
          syllabus_content_point_id: cp.id,
          difficulty: q.difficulty || "medium",
          question_type: q.question_type || "short_answer",
          marks: Number.isFinite(q.marks) ? q.marks : 2,
          question_text: q.question_text || "",
          model_answer: q.model_answer || null,
          marking_points: q.marking_points || [],
          accepted_keywords: q.accepted_keywords || [],
          explanation: q.explanation || null,
          common_mistakes: q.common_mistakes || [],
          exam_skill_tested: q.exam_skill_tested || null,
          generated_by_provider: "ollama",
          generated_by_model: MODEL,
          status: "approved",
        }));
        await admin.from("zscribe_questions").insert(rows);

        await admin.from("question_generation_jobs").update({
          status: "done", completed_at: new Date().toISOString(), last_error: null,
        }).eq("id", job.id);
        done++;
      } catch (e) {
        const err = (e as Error).message;
        const isFatal = job.attempts + 1 >= 3;
        await admin.from("question_generation_jobs").update({
          status: isFatal ? "failed" : "pending",
          last_error: err,
        }).eq("id", job.id);
        failed++;
      }
    }

    return json(200, { ok: true, processed: jobs.length, done, failed });
  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
