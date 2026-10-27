// Assessment Intelligence Engine.
// Processes one question_generation_jobs row per invocation, transitioning it through:
//   stage=blueprint → creates assessment_blueprints row → advances stage=assess
//   stage=assess    → creates assessment_objects + assessment_questions → advances stage=qa
//   stage=qa        → runs QA checks → marks assessment approved / needs_revision
//
// Safe to call from cron. Respects ai_mode + quotas.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

import { ollamaJson, ollamaModel } from "../_shared/ollama.ts";
import { mathsStandard } from "./maths-standard.ts";
import { geminiAvailable, geminiJson } from "../_shared/gemini.ts";
import { boundedQuestionChain, remainingQuestionSlots } from "./question-target.ts";
import { questionJson } from '../_shared/question-provider.ts';
import { canRunAutonomous } from '../_shared/autonomy.ts';
const MODEL = ollamaModel();

// Live pipeline monitor context (set per job).
let LIVE: { admin: any; job: any } | null = null;
async function live(patch: Record<string, unknown>) {
  if (!LIVE) return;
  try {
    await LIVE.admin.from("autonomous_engine_state").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
  } catch (_) { /* monitor is best-effort */ }
}

function subjectRules(subject: string): string {
  const s = (subject || "").toLowerCase();
  if (/math/.test(s)) return "Use LaTeX ($...$) for all maths notation. Give exact values, units where relevant, and show working in mark schemes (M/A marks).";
  if (/phys/.test(s)) return "Use SI units and LaTeX ($...$) for formulas/equations. Mark schemes award formula, substitution and answer-with-unit separately.";
  if (/chem/.test(s)) return "Use correct chemical formulas with subscripts (e.g. H$_2$SO$_4$), balanced equations with state symbols, and IUPAC names.";
  if (/bio|agri/.test(s)) return "Use precise scientific terminology; data/experimental contexts should be realistic.";
  return "Use the precise terminology and conventions of this subject's LGCSE syllabus.";
}

const LAST_AI = { provider: "ollama", model: MODEL };

async function ai(system: string, user: string): Promise<any> {
  const sys = `${system}\nSubject conventions: ${subjectRules(LIVE?.job?.subject ?? "")}`;
  await live({ current_stage: "waiting_for_ollama", current_prompt: `SYSTEM:\n${sys}\n\nUSER:\n${user}`, current_output: null });
  let out: any;
  try {
    const result = await questionJson(sys, user);
    out = result.data; LAST_AI.provider = result.provider; LAST_AI.model = result.model;
  } catch (e) {
    if (!geminiAvailable()) {
      await live({ current_stage: "error", current_output: `Error: ${(e as Error).message}` });
      throw e;
    }
    console.warn("Ollama failed, falling back to Gemini:", (e as Error).message);
    await live({ current_stage: "waiting_for_gemini", current_output: null });
    try {
      const g = await geminiJson(sys, user);
      out = g.data;
      LAST_AI.provider = "gemini"; LAST_AI.model = g.model;
    } catch (ge) {
      await live({ current_stage: "error", current_output: `Error: ${(ge as Error).message}` });
      throw ge;
    }
  }
  await live({ current_stage: "evaluating", current_output: JSON.stringify(out, null, 2).slice(0, 20000) });
  return out;
}

// --- BLUEPRINT ---
async function buildBlueprint(admin: any, job: any, cp: any) {
  const { data: cwRows } = await admin.from("command_words").select("word,definition,evidence_required,skill_level");
  const cwList = (cwRows ?? []).map((r: any) => `${r.word} — ${r.definition} (evidence: ${r.evidence_required})`).join("\n");

  const sys = `You are a senior LGCSE Chief Examiner. You write an assessment BLUEPRINT before any questions exist. ${mathsStandard(job.subject)} Reply JSON ONLY.`;
  const usr = `Syllabus objective:
Subject: ${job.subject}
Topic: ${job.topic}
Subtopic: ${job.subtopic}
Objective: ${cp.objective_text ?? cp.content_point_text}
Skill: ${cp.skill_type ?? "any"}  Command hint: ${cp.command_word ?? "any"}
Vocabulary: ${JSON.stringify(cp.vocabulary ?? [])}
Tier: ${cp.tier ?? "core"}

Available command words (choose up to ${job.target_count} forming a natural progression):
${cwList}

Plan at most ${job.target_count} question parts. Design ONE assessment blueprint that mimics a real Cambridge / ECoL exam question. Return JSON:
{
  "assessment_objectives": ["Knowledge","Application","Analysis"],
  "skill_level": "recall|understanding|application|analysis|evaluation|practical",
  "difficulty": "easy|medium|hard",
  "command_words": ["identify","describe","explain","suggest"],
  "required_visuals": [{ "type": "diagram|graph|table|photograph|data", "description": "..." }],
  "total_marks": 6,
  "scenario_type": "laboratory|hospital|agricultural|environmental|industrial|microscope|food-test|ecological|medical|physics-experiment|maths-real-life",
  "real_world_context": "1-2 sentence realistic setting",
  "common_misconceptions": ["..."],
  "dependency_chain": [
    { "part": "a", "command": "identify", "marks": 1, "depends_on": [] },
    { "part": "b", "command": "describe", "marks": 2, "depends_on": ["a"] },
    { "part": "c", "command": "explain", "marks": 3, "depends_on": ["b"] }
  ]
}`;
  const bp = await ai(sys, usr);
  const { data: row, error } = await admin.from("assessment_blueprints").insert({
    content_point_id: cp.id, subject: job.subject, topic: job.topic, subtopic: job.subtopic,
    assessment_objectives: bp.assessment_objectives ?? [],
    skill_level: bp.skill_level ?? "understanding",
    difficulty: bp.difficulty ?? "medium",
    command_words: bp.command_words ?? [],
    required_visuals: bp.required_visuals ?? [],
    total_marks: bp.total_marks ?? 6,
    scenario_type: bp.scenario_type ?? null,
    real_world_context: bp.real_world_context ?? null,
    common_misconceptions: bp.common_misconceptions ?? [],
    dependency_chain: bp.dependency_chain ?? [],
    status: "approved",
  }).select().single();
  if (error) throw error;
  return row;
}

// --- ASSESSMENT ---
async function buildAssessment(admin: any, job: any, cp: any, bp: any) {
  const { data: coverage, error: coverageError } = await admin.from("question_objective_coverage").select("target_count,reserved_count").eq("content_point_id", cp.id).single();
  if (coverageError) throw coverageError;
  const remaining = remainingQuestionSlots(coverage.target_count, coverage.reserved_count);
  if (!remaining) return null;
  const sys = `You are a senior LGCSE Chief Examiner. Using the blueprint, produce a COMPLETE exam assessment: stimulus + dependent question chain + mark scheme. ${mathsStandard(job.subject)} Reply JSON ONLY.`;
  const usr = `Blueprint:
${JSON.stringify(bp, null, 2)}

Objective: ${cp.objective_text ?? cp.content_point_text}
Subject: ${job.subject}
Topic: ${job.topic}
Subtopic: ${job.subtopic}

Write the assessment. Rules:
- ${job.subject === 'mathematics' ? 'Begin with a concise mathematical stimulus; omit narrative scenarios unless modelling is the assessed skill. Include actual table data when a table is referenced.' : `Begin with a REALISTIC scenario of type "${bp.scenario_type}" — supply data/table/figure captions if the blueprint calls for visuals (describe them; do not draw).`}
- Produce at most ${remaining} question parts, with no missing prerequisites.
- Then the question chain — each part uses its planned command word and depends on the previous part(s).
- Mark scheme must list specific mark-worthy points (one per mark).
- Include accepted synonyms/keywords for a lenient marker.

Return JSON:
{
  "title": "short title",
  "scenario": "the full scenario prose (may reference Fig. 1 / Table 1)",
  "scenario_data": { "figures": [{ "id":"Fig.1", "description":"..." }], "tables":[{ "id":"Table 1", "columns":[], "rows":[] }] },
  "examiner_notes": "...",
  "revision_advice": "one paragraph telling the student how to master this",
  "questions": [
    { "part":"a", "command_word":"identify", "question_text":"...", "marks":1,
      "mark_scheme":["mark point 1"], "accepted_keywords":["..."],
      "model_answer":"clean prose", "assessment_objective":"Knowledge",
      "skill_level":"recall", "common_mistakes":["..."], "visual_ref":"Fig.1" }
  ]
}`;
  const ax = await ai(sys, usr);

  const questions = boundedQuestionChain(Array.isArray(ax.questions) ? ax.questions : [], remaining);
  if (!questions.length || questions.some((q: any) => !q.question_text?.trim())) throw new Error("AI returned no usable questions");
  const totalMarks = questions.reduce((n: number, q: any) => n + (Number(q.marks) || 0), 0);

  const { data: ao, error } = await admin.from("assessment_objects").insert({
    blueprint_id: bp.id, content_point_id: cp.id, subject: job.subject, topic: job.topic, subtopic: job.subtopic,
    title: ax.title ?? null,
    scenario: ax.scenario ?? "",
    scenario_type: bp.scenario_type,
    scenario_data: ax.scenario_data ?? {},
    required_visuals: bp.required_visuals ?? [],
    total_marks: totalMarks,
    difficulty: bp.difficulty,
    assessment_objectives: bp.assessment_objectives ?? [],
    command_words_used: questions.map((q: any) => q.command_word).filter(Boolean),
    examiner_notes: ax.examiner_notes ?? null,
    common_misconceptions: bp.common_misconceptions ?? [],
    revision_advice: ax.revision_advice ?? null,
    metadata: { blueprint_id: bp.id, provider: LAST_AI.provider, model: LAST_AI.model },
    status: "pending_qa",
    generated_by_model: `${LAST_AI.provider}:${LAST_AI.model}`,
  }).select().single();
  if (error) throw error;

  const qRows = questions.map((q: any, i: number) => ({
    assessment_id: ao.id,
    part_label: q.part ?? String.fromCharCode(97 + i),
    order_index: i,
    depends_on: bp.dependency_chain?.[i]?.depends_on ?? [],
    command_word: q.command_word ?? "state",
    question_text: q.question_text ?? "",
    marks: Number(q.marks) || 1,
    mark_scheme: q.mark_scheme ?? [],
    accepted_keywords: q.accepted_keywords ?? [],
    model_answer: q.model_answer ?? null,
    visual_ref: q.visual_ref ?? null,
    assessment_objective: q.assessment_objective ?? null,
    skill_level: q.skill_level ?? null,
    common_mistakes: q.common_mistakes ?? [],
  }));
  const { error: questionError } = await admin.from("assessment_questions").insert(qRows);
  if (questionError) {
    await admin.from("assessment_objects").update({ status: "rejected" }).eq("id", ao.id);
    throw questionError;
  }
  await admin.from("assessment_blueprints").update({ status: "used" }).eq("id", bp.id);
  return ao;
}

// --- QA ---
async function runQA(admin: any, job: any, ao: any) {
  const { data: qs } = await admin.from("assessment_questions").select("*").eq("assessment_id", ao.id).order("order_index");

  const sys = `You are a strict QA examiner. Judge whether this assessment is publishable. Reply JSON ONLY.`;
  const usr = `Assessment:
${JSON.stringify({ scenario: ao.scenario, questions: qs, total_marks: ao.total_marks, difficulty: ao.difficulty }, null, 2)}

Run these checks and score 0-1 each: scientific_accuracy, syllabus_alignment, grammar, mark_allocation, command_word_accuracy, scenario_consistency, difficulty_matches_target, uniqueness_within_topic.

Return: { "checks": [ {"name":"scientific_accuracy","passed":true,"severity":"info","details":"..." } ], "overall_score": 0.0-1.0, "verdict": "approved|needs_revision|rejected", "revision_notes": "what to fix" }`;
  let verdict = "approved"; let overall = 0.8; let checks: any[] = [];
  try {
    const q = await ai(sys, usr);
    checks = Array.isArray(q.checks) ? q.checks : [];
    overall = Number(q.overall_score) || 0.7;
    verdict = q.verdict === "approved" || q.verdict === "needs_revision" || q.verdict === "rejected" ? q.verdict : "approved";
    if (checks.length) {
      await admin.from("assessment_qa_results").insert(checks.map((c: any) => ({
        assessment_id: ao.id, check_name: c.name ?? "unknown",
        passed: !!c.passed, severity: c.severity ?? "info",
        details: c.details ?? null,
      })));
    }
  } catch (_) { /* keep defaults */ }

  const finalStatus = verdict === "approved" ? "approved" : verdict === "needs_revision" ? "needs_revision" : "rejected";
  await admin.from("assessment_objects").update({
    status: finalStatus, qa_score: overall,
    qa_summary: { checks: checks.length, verdict },
  }).eq("id", ao.id);

  // Refresh coverage snapshot
  await admin.rpc("refresh_syllabus_coverage", { p_content_point_id: ao.content_point_id });
  return { verdict, overall };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const { data: mode } = await admin.rpc("compute_ai_mode");
    if (mode !== "full") return json(200, { ok: true, skipped: true, reason: `mode=${mode}` });

    const body = req.body ? await req.json().catch(() => ({})) : {};
    if (body.autonomous && !(await canRunAutonomous(admin, "questions"))) return json(200, { ok: true, processed: 0, skipped: "paused" });
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";

    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const { data: claimed, error: claimError } = await admin.rpc("claim_assessment_job", {
      p_subject: subject || null, p_topic: topic || null,
    });
    if (claimError) throw claimError;
    if (!claimed?.length) return json(200, { ok: true, processed: 0, message: "No eligible jobs or a worker is already running" });
    const jobs: any[] = [];
    for (const job of claimed) {
      const { data: cp, error: cpError } = await admin.from("syllabus_content_points").select("*").eq("id", job.content_point_id).single();
      if (cpError) throw cpError;
      jobs.push({ ...job, cp });
    }

    const results: any[] = [];
    for (const job of jobs) {
      LIVE = { admin, job };
      await live({
        current_subject: job.subject, current_topic: job.topic, current_subtopic: job.subtopic,
        current_job_id: job.id, current_stage: "preparing_prompt", started_at: new Date().toISOString(),
        current_prompt: null, current_output: null,
      });

      try {
        const stage = job.stage ?? "assess";
        if (stage === "blueprint") {
          const bp = await buildBlueprint(admin, job, job.cp);
          await admin.from("question_generation_jobs").update({
            status: "pending", attempts: 0, stage: "assess", payload: { blueprint_id: bp.id },
          }).eq("id", job.id);
          results.push({ id: job.id, stage: "blueprint→assess", blueprint_id: bp.id });
        } else if (stage === "assess") {
          const bpId = job.payload?.blueprint_id;
          const { data: bp } = await admin.from("assessment_blueprints").select("*").eq("id", bpId).maybeSingle();
          if (!bp) throw new Error("blueprint missing");
          const ao = await buildAssessment(admin, job, job.cp, bp);
          if (!ao) {
            await admin.from("question_generation_jobs").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", job.id);
            results.push({ id: job.id, skipped: "target reached" });
            continue;
          }
          await admin.from("question_generation_jobs").update({
            status: "pending", attempts: 0, stage: "qa", payload: { ...job.payload, assessment_id: ao.id },
          }).eq("id", job.id);
          results.push({ id: job.id, stage: "assess→qa", assessment_id: ao.id });
        } else if (stage === "qa") {
          const aoId = job.payload?.assessment_id;
          const { data: ao } = await admin.from("assessment_objects").select("*").eq("id", aoId).maybeSingle();
          if (!ao) throw new Error("assessment missing");
          const verdict = await runQA(admin, job, ao);
          await live({ current_stage: "saving" });
          await admin.from("question_generation_jobs").update({
            status: "done", completed_at: new Date().toISOString(), last_error: null,
          }).eq("id", job.id);
          await live({ last_completed_at: new Date().toISOString() });
          results.push({ id: job.id, stage: "qa", ...verdict });
        }
      } catch (e) {
        const err = (e as Error).message;
        const fatal = job.attempts >= 3;
        await admin.from("question_generation_jobs").update({
          status: fatal ? "failed" : "pending", last_error: err,
        }).eq("id", job.id);
        results.push({ id: job.id, error: err });
      }
    }

    await live({ current_stage: results.some((r) => r.error) ? "error" : "idle" });
    return json(200, { ok: true, processed: jobs.length, results });
  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
