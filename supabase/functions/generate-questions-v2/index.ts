// Multi-subject LGCSE Question Engine v2
// Systematic: syllabus point + template -> blueprint -> AI -> validate -> save.
// Never saves placeholder / fallback garbage. Returns honest counts.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";
import { getSubjectConfig, normalizeSubjectKey } from "../_shared/subject-config.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

// ---------- Types ----------
interface Body {
  subject?: string;
  topic: string;
  topicId?: string;
  subtopic: string;
  count?: number;
  difficultyMix?: string;
  questionType?: string;
  includeVisuals?: boolean;
  force?: boolean;
}
interface SyllabusPoint {
  id: string;
  topic: string;
  subtopic: string;
  content_point: string;
  learning_objective: string;
  keywords: string[];
  command_words: string[];
  common_mistakes: string[];
  question_angles: string[];
  required_visuals: string[];
  exam_notes: string | null;
  difficulty_level: string;
  _source?: "exact" | "legacy";
  _code?: string | null;
}
interface Template {
  id: string;
  template_key: string;
  title: string;
  question_type: string;
  command_word: string;
  assessment_objective: string;
  min_marks: number;
  max_marks: number;
  stem_required: boolean;
  parts_required: boolean;
  visual_required: boolean;
  question_pattern: string | null;
  marking_pattern: any[];
}
interface Blueprint {
  question_number: number;
  syllabus_point: SyllabusPoint;
  template: Template;
  marks: number;
  difficulty: string;
  question_angle: string;
  context_style: string;
  visual_required: boolean;
  visual_type: string;
}

// ---------- Banned phrases ----------
const BANNED_PHRASES = [
  "is a biology syllabus area",
  "is a syllabus area",
  "this question tests the syllabus point",
  "explain explanation",
  "describe identify",
  "using correct keywords",
  "answer part a using the information given in the stem",
  "answer part b using the information given in the stem",
  "answer part c using the information given in the stem",
  "no part question text yet",
  "a correct answer should include",
  "basic recall",
  "application to a biological situation",
  "explanation using correct keywords",
  "content point",
  "syllabus point",
  "question angle",
  "skill focus",
];

const BELOW_TO_ABOVE: Record<string, string> = {
  "diagram below": "diagram above",
  "graph below": "graph above",
  "table below": "table above",
  "figure below": "figure above",
  "image below": "image above",
};

// ---------- Helpers ----------
function jsonResp(body: any, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function replaceBelowWithAbove(text: string): string {
  if (!text) return text;
  let t = text;
  for (const [k, v] of Object.entries(BELOW_TO_ABOVE)) {
    t = t.replace(new RegExp(k, "gi"), v);
  }
  return t;
}

function fingerprintFor(q: any): string {
  const parts = Array.isArray(q.question_parts)
    ? q.question_parts.map((p: any) => String(p?.question_text || "")).join(" || ")
    : "";
  const text = [q.question_stem || "", q.question_text || "", parts]
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, 240);
}

function similarityHigh(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const wa = new Set(a.split(/\W+/).filter((w) => w.length > 3));
  const wb = new Set(b.split(/\W+/).filter((w) => w.length > 3));
  if (wa.size === 0 || wb.size === 0) return false;
  let overlap = 0;
  for (const w of wa) if (wb.has(w)) overlap++;
  const ratio = overlap / Math.min(wa.size, wb.size);
  return ratio >= 0.75;
}

function extractJson(raw: string): any | null {
  if (!raw) return null;
  const cleaned = raw.replace(/```json|```/g, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try { return JSON.parse(cleaned.slice(first, last + 1)); } catch {}
  }
  return null;
}

// ---------- Validation ----------
function validateQuestion(q: any, bp: Blueprint): string[] {
  const errors: string[] = [];
  if (!q || typeof q !== "object") return ["not an object"];

  const stem = String(q.question_stem || "");
  const text = String(q.question_text || "");
  const parts = Array.isArray(q.question_parts) ? q.question_parts : [];
  const lowAll = [stem, text, parts.map((p: any) => p?.question_text || "").join(" ")]
    .join(" ")
    .toLowerCase();

  for (const bad of BANNED_PHRASES) {
    if (lowAll.includes(bad)) errors.push(`banned phrase: "${bad}"`);
  }

  // Coerce single-part to a single question
  if (parts.length === 1) {
    q.question_text = parts[0]?.question_text || q.question_text;
    q.question_parts = [];
    q.question_format = "single";
  }
  const finalParts: any[] = Array.isArray(q.question_parts) ? q.question_parts : [];

  // Text required
  if (!text.trim() && finalParts.length === 0) {
    errors.push("empty question_text and no parts");
  }
  if (text && text.trim().toLowerCase() === bp.syllabus_point.content_point.toLowerCase()) {
    errors.push("question_text is just the syllabus content point");
  }
  if (text && text.trim().length < 25 && finalParts.length === 0) {
    errors.push("question_text is too short / generic");
  }

  // Model answer
  if (!String(q.model_answer || "").trim() && finalParts.length === 0) {
    errors.push("missing model_answer");
  }

  // Marking
  const marking = Array.isArray(q.marking_points) ? q.marking_points : [];
  if (marking.length === 0 && finalParts.length === 0) {
    errors.push("marking_points is empty");
  }
  const marks = Number(q.marks || bp.marks);
  if (marks > 1 && marking.length < marks && finalParts.length === 0) {
    errors.push(`marking_points (${marking.length}) fewer than marks (${marks})`);
  }

  // Keywords + rules
  if ((Array.isArray(q.accepted_keywords) ? q.accepted_keywords.length : 0) === 0) {
    errors.push("accepted_keywords empty");
  }
  if ((Array.isArray(q.answer_checking_rules) ? q.answer_checking_rules.length : 0) === 0) {
    errors.push("answer_checking_rules empty");
  }

  // Stem with parts
  if (bp.template.parts_required) {
    if (finalParts.length < 2) {
      errors.push("template requires 2+ parts");
    }
    if (!stem || stem.trim().length < 25) {
      errors.push("stem question requires a real stem (>=25 chars)");
    }
    for (let i = 0; i < finalParts.length; i++) {
      const p = finalParts[i] || {};
      const label = String(p.label || "");
      const pt = String(p.question_text || "").trim();
      if (!pt) errors.push(`part ${label || i + 1}: missing question_text`);
      if (pt && pt.length < 15) errors.push(`part ${label || i + 1}: question_text too short`);
      if (!String(p.model_answer || "").trim()) errors.push(`part ${label || i + 1}: missing model_answer`);
      if (!Array.isArray(p.marking_points) || p.marking_points.length === 0) {
        errors.push(`part ${label || i + 1}: missing marking_points`);
      }
      if (!Array.isArray(p.answer_checking_rules) || p.answer_checking_rules.length === 0) {
        errors.push(`part ${label || i + 1}: missing answer_checking_rules`);
      }
    }
  }

  // Visual
  if (bp.template.visual_required || bp.visual_required) {
    const vp = String(q.visual_prompt || "");
    if (vp.length < 300) errors.push("visual_prompt must be >=300 chars when diagram is required");
    if (!/label|axis|axes|arrow|colour|color|layout|style|diagram|graph/i.test(vp)) {
      errors.push("visual_prompt must describe labels/layout/style");
    }
    q.diagram_required = true;
  }

  return errors;
}

// ---------- Prompt ----------
function buildPrompt(bp: Blueprint, includeVisuals: boolean, previous: string[], subject: string): string {
  const sp = bp.syllabus_point;
  const tmpl = bp.template;
  const config = getSubjectConfig(subject);
  return `You are a ${config.name} examiner and marking scheme writer for LGCSE ${config.name} (Lesotho).

You are NOT inventing the structure. You are filling this blueprint to create ONE original LGCSE-style ${config.name} question.

Rules — read carefully:
- Do not copy ECoL past paper wording.
- Do not claim the question is official ECoL.
- Do not expose internal authoring words like "syllabus point", "content point", "learning objective", "question angle", "keywords", "skill focus", "basic recall", or "application to a biological situation".
- The question must read like text printed on an exam paper, not a syllabus note.
- If you reference a visual, say "the diagram/graph/table above" — never "below".
- If marks > 1, marking_points length must equal marks.
- model_answer must be a real worked answer, not a placeholder.

Blueprint:
- topic: ${sp.topic}
- subtopic: ${sp.subtopic}
- syllabus content (use as factual basis, DO NOT quote verbatim as the question): "${sp.content_point}"
- learning objective: "${sp.learning_objective}"
- common mistakes to design around: ${JSON.stringify(sp.common_mistakes)}
- required keywords in model answer / accepted_keywords: ${JSON.stringify(sp.keywords)}
- question angle: ${bp.question_angle}
- context style: ${bp.context_style}
- template: ${tmpl.template_key} — ${tmpl.title}
- command_word: ${tmpl.command_word}
- assessment_objective: ${tmpl.assessment_objective}
- marks: ${bp.marks}
- stem_required: ${tmpl.stem_required}
- parts_required: ${tmpl.parts_required}
- visual_required: ${bp.visual_required && includeVisuals}
- marking_pattern: ${JSON.stringify(tmpl.marking_pattern)}

${previous.length ? `Already-generated questions in this run (DO NOT repeat or paraphrase any of these):\n${previous.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : ""}

Return ONLY valid JSON (no prose, no markdown) with this exact shape:
{
  "question_title": "short admin title",
  "question_stem": "${tmpl.stem_required ? "real stem paragraph describing the scenario / data / diagram" : ""}",
  "question_text": "${tmpl.parts_required ? "" : "the full question as it would appear on an exam paper"}",
  "question_parts": ${tmpl.parts_required ? `[
    {"label":"(a)","question_text":"...","marks":1,"command_word":"State","model_answer":"...","marking_points":["..."],"answer_checking_rules":["..."]},
    {"label":"(b)","question_text":"...","marks":${Math.max(bp.marks - 1, 1)},"command_word":"Explain","model_answer":"...","marking_points":["..."],"answer_checking_rules":["..."]}
  ]` : "[]"},
  "student_instructions": "short instructions for the student",
  "question_type": "${tmpl.parts_required ? "stem_parts" : tmpl.question_type}",
  "difficulty": "${bp.difficulty}",
  "marks": ${bp.marks},
  "time_limit_minutes": ${Math.max(1, bp.marks)},
  "assessment_objective": "${tmpl.assessment_objective}",
  "command_word": "${tmpl.command_word}",
  "syllabus_content": "one-sentence factual statement of the ${config.name} being tested (NOT a meta description, NOT 'is a syllabus area')",
  "syllabus_skill": "short label like 'recall', 'application', 'analysis'",
  "context": "short real-world or biological context",
  "answer_space_type": "${tmpl.parts_required ? "paragraph" : "lines"}",
  "answer_space_lines": ${Math.max(2, bp.marks + 1)},
  "answer_space_placeholder": "Write your answer here...",
  "model_answer": "a real worked answer for the overall question",
  "marking_points": ${tmpl.parts_required ? "[]" : `["${bp.marks} specific awardable marking points"]`},
  "accepted_keywords": ["specific ${config.name} terms students must use"],
  "rejected_phrases": ["weak / vague phrases that should NOT score"],
  "common_mistakes": ["specific student errors related to this exact question"],
  "say_this_not_that": [{"say":"...","not":"..."}],
  "answer_checking_rules": ["usable rules e.g. 'must include the word denature'"],
  "exam_skill_tested": "short label",
  "explanation": "after-marking explanation for the student",
  "formula_required": false,
  "formula_reference": "",
  "diagram_required": ${bp.visual_required && includeVisuals},
  "visual_ready": false,
  "visual_type": "${bp.visual_type || "none"}",
  "visual_title": "${bp.visual_required && includeVisuals ? "short visual title" : ""}",
  "visual_prompt": "${bp.visual_required && includeVisuals ? "300+ character description of the diagram or graph including axes, labels, layout, style" : ""}",
  "visual_labels": [],
  "visual_image_url": "",
  "visual_svg": ""
}`;
}

// ---------- Blueprint builder ----------
function buildBlueprints(
  count: number,
  points: SyllabusPoint[],
  templates: Template[],
  includeVisuals: boolean,
  difficultyMix: string,
  questionType: string,
): Blueprint[] {
  const blueprints: Blueprint[] = [];
  if (points.length === 0 || templates.length === 0) return blueprints;

  // Difficulty rotation
  const diffs = difficultyMix === "easy" ? ["easy"]
    : difficultyMix === "hard" ? ["medium", "hard", "hard"]
    : difficultyMix === "medium" ? ["medium"]
    : ["easy", "medium", "medium", "hard"];

  // Template pool based on questionType
  let templatePool = templates.filter((t) => t.is_active !== false);
  if (questionType === "structured") templatePool = templatePool.filter((t) => t.question_type !== "short_answer");
  if (questionType === "short_answer") templatePool = templatePool.filter((t) => t.question_type === "short_answer");
  if (templatePool.length === 0) templatePool = templates;

  for (let i = 0; i < count; i++) {
    const sp = points[i % points.length];
    const tmpl = templatePool[i % templatePool.length];
    const angle = sp.question_angles[i % Math.max(sp.question_angles.length, 1)] || sp.learning_objective;
    const visualReq = tmpl.visual_required && includeVisuals;
    const contextStyles = ["a student investigation", "everyday observation", "a school laboratory practical", "an industrial example", "an exam-style data set"];
    blueprints.push({
      question_number: i + 1,
      syllabus_point: sp,
      template: tmpl,
      marks: Math.min(Math.max(tmpl.min_marks, tmpl.min_marks), tmpl.max_marks),
      difficulty: diffs[i % diffs.length],
      question_angle: angle,
      context_style: contextStyles[i % contextStyles.length],
      visual_required: visualReq,
      visual_type: visualReq ? (sp.required_visuals[0] || "diagram") : "none",
    });
  }
  return blueprints;
}

// ---------- Main ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Auth
    const { data: userData } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (!user) return jsonResp({ success: false, error: "Unauthorized" }, 401);

    // Admin check
    const emailIsSuper = (user.email || "").toLowerCase() === SUPER_ADMIN_EMAIL;
    let isAdmin = emailIsSuper;
    if (!isAdmin) {
      const { data: roles } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "super_admin", "content_editor"]);
      isAdmin = (roles || []).length > 0;
    }
    if (!isAdmin) return jsonResp({ success: false, error: "Admin access required" }, 403);

    const body = (await req.json()) as Body;
    const requestedSubject = String(body.subject || "biology").trim();
    const subject = normalizeSubjectKey(requestedSubject || "biology");
    const subjectConfig = getSubjectConfig(subject);
    const topic = String(body.topic || "").trim();
    const topicId = String(body.topicId || "").trim();
    const subtopic = String(body.subtopic || "").trim();
    const count = Math.min(Math.max(Number(body.count || 1), 1), 20);
    const difficultyMix = String(body.difficultyMix || "mixed");
    const questionType = String(body.questionType || "mixed");
    const includeVisuals = !!body.includeVisuals;

    if (!topic || !subtopic) return jsonResp({ success: false, error: "topic and subtopic required" }, 400);

    // Prefer the exact-wording syllabus_content_points table (LGCSE official).
    let points: SyllabusPoint[] = [];
    {
      let q = admin
        .from("syllabus_content_points")
        .select("*")
        .eq("subject_key", subject)
        .ilike("subtopic", subtopic)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (topicId) q = q.eq("topic_id", topicId);
      const { data: exactRaw } = await q;
      points = (exactRaw || []).map((r: any) => ({
        id: r.id,
        topic: topic,
        subtopic: r.subtopic,
        content_point: r.content_point_text,
        learning_objective: r.content_point_text,
        keywords: [],
        command_words: [],
        common_mistakes: [],
        question_angles: [],
        required_visuals: [],
        exam_notes: null,
        difficulty_level: "medium",
        _source: "exact",
        _code: r.code || null,
      }));
    }

    // Fallback to legacy biology_syllabus_points if exact table has nothing yet for this subtopic.
    if (points.length === 0) {
      const { data: legacyRaw } = await admin
        .from("biology_syllabus_points")
        .select("*")
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      points = ((legacyRaw || []) as any[]).map((r) => ({ ...r, _source: "legacy" as const }));
    }

    if (points.length === 0) {
      return jsonResp({
        success: false,
        error: `No syllabus points found for ${subjectConfig.name} > ${topic} > ${subtopic}. Seed syllabus_content_points first.`,
      }, 400);
    }

    const { data: templatesRaw } = await admin
      .from("biology_question_templates")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    const templates = (templatesRaw || []) as Template[];

    if (templates.length === 0) {
      return jsonResp({ success: false, error: "No question templates available" }, 500);
    }

    // Create run
    const { data: runRow } = await admin
      .from("question_generation_runs")
      .insert({
        created_by: user.id,
        subject, topic, subtopic,
        requested_count: count,
        status: "running",
      })
      .select("id")
      .single();
    const runId: string = runRow?.id;

    const blueprints = buildBlueprints(count, points, templates, includeVisuals, difficultyMix, questionType);
    const acceptedQuestions: any[] = [];
    const previousTexts: string[] = [];
    const rejections: { question_number: number; reason: string; raw: any }[] = [];
    let providerUsed = "";
    let modelUsed = "";

    async function aiCall(prompt: string): Promise<string> {
      const out = await callWithFallback(
        [
          { role: "system", content: `You are a strict JSON-only ${subjectConfig.name} examiner for LGCSE. Output ONLY valid JSON, no prose.` },
          { role: "user", content: prompt },
        ],
        { functionName: "generate-questions-v2", userId: user.id },
      );
      providerUsed = out.provider;
      modelUsed = out.model;
      return out.text;
    }

    for (const bp of blueprints) {
      try {
        // First pass
        let raw = await aiCall(buildPrompt(bp, includeVisuals, previousTexts, subject));
        let parsed = extractJson(raw);
        if (!parsed) {
          // Repair once
          raw = await aiCall(buildPrompt(bp, includeVisuals, previousTexts, subject) + "\n\nIMPORTANT: previous output was not valid JSON. Return ONLY the JSON object.");
          parsed = extractJson(raw);
        }
        if (!parsed) {
          rejections.push({ question_number: bp.question_number, reason: "AI returned no valid JSON after repair", raw: { raw: raw?.slice(0, 500) } });
          continue;
        }

        // Normalize text
        parsed.question_stem = replaceBelowWithAbove(parsed.question_stem || "");
        parsed.question_text = replaceBelowWithAbove(parsed.question_text || "");
        if (Array.isArray(parsed.question_parts)) {
          parsed.question_parts = parsed.question_parts.map((p: any) => ({ ...p, question_text: replaceBelowWithAbove(p?.question_text || "") }));
        }

        // Validate
        let errors = validateQuestion(parsed, bp);
        if (errors.length > 0) {
          // Repair once with errors fed back
          const repairPrompt = buildPrompt(bp, includeVisuals, previousTexts, subject)
            + `\n\nThe previous attempt was rejected for these reasons:\n${errors.map((e) => `- ${e}`).join("\n")}\nFix ALL of these and return only valid JSON.`;
          const raw2 = await aiCall(repairPrompt);
          const parsed2 = extractJson(raw2);
          if (parsed2) {
            parsed2.question_stem = replaceBelowWithAbove(parsed2.question_stem || "");
            parsed2.question_text = replaceBelowWithAbove(parsed2.question_text || "");
            if (Array.isArray(parsed2.question_parts)) {
              parsed2.question_parts = parsed2.question_parts.map((p: any) => ({ ...p, question_text: replaceBelowWithAbove(p?.question_text || "") }));
            }
            const errors2 = validateQuestion(parsed2, bp);
            if (errors2.length === 0) {
              parsed = parsed2;
              errors = [];
            } else {
              errors = errors2;
            }
          }
        }
        if (errors.length > 0) {
          rejections.push({ question_number: bp.question_number, reason: `validation failed: ${errors.join("; ")}`, raw: parsed });
          continue;
        }

        // Duplicate check
        const fp = fingerprintFor(parsed);
        const dup = previousTexts.find((prev) => similarityHigh(prev, fp));
        if (dup) {
          // Try one rewrite
          const rewritePrompt = buildPrompt(bp, includeVisuals, previousTexts, subject)
            + `\n\nThe previous attempt is too similar to a question already in this run. Rewrite using a clearly different angle, scenario, or numbers, while still testing the same content point.`;
          const raw3 = await aiCall(rewritePrompt);
          const parsed3 = extractJson(raw3);
          if (parsed3) {
            parsed3.question_stem = replaceBelowWithAbove(parsed3.question_stem || "");
            parsed3.question_text = replaceBelowWithAbove(parsed3.question_text || "");
            const errors3 = validateQuestion(parsed3, bp);
            const fp3 = fingerprintFor(parsed3);
            if (errors3.length === 0 && !previousTexts.find((prev) => similarityHigh(prev, fp3))) {
              parsed = parsed3;
            } else {
              rejections.push({ question_number: bp.question_number, reason: "duplicate of earlier question in run (rewrite still too similar)", raw: parsed });
              continue;
            }
          } else {
            rejections.push({ question_number: bp.question_number, reason: "duplicate of earlier question in run", raw: parsed });
            continue;
          }
        }

        previousTexts.push(fingerprintFor(parsed));
        acceptedQuestions.push({ parsed, bp });
      } catch (e) {
        if (isCreditsExhaustedError(e)) {
          rejections.push({ question_number: bp.question_number, reason: "AI credits exhausted — please add funds and retry", raw: null });
          break;
        }
        rejections.push({ question_number: bp.question_number, reason: `error: ${e instanceof Error ? e.message : String(e)}`, raw: null });
      }
    }

    // Persist accepted
    const inserted: any[] = [];
    for (let i = 0; i < acceptedQuestions.length; i++) {
      const { parsed, bp } = acceptedQuestions[i];
      const row: any = {
        subject,
        topic,
        subtopic,
        difficulty: parsed.difficulty || bp.difficulty,
        question_type: parsed.question_type || (bp.template.parts_required ? "stem_parts" : bp.template.question_type),
        question_format: bp.template.parts_required && Array.isArray(parsed.question_parts) && parsed.question_parts.length >= 2 ? "stem_parts" : "single",
        marks: parsed.marks || bp.marks,
        question_title: parsed.question_title || null,
        question_text: parsed.question_text || "",
        question_stem: parsed.question_stem || null,
        question_parts: Array.isArray(parsed.question_parts) ? parsed.question_parts : [],
        model_answer: parsed.model_answer || null,
        marking_points: parsed.marking_points || [],
        accepted_keywords: parsed.accepted_keywords || [],
        rejected_phrases: parsed.rejected_phrases || [],
        common_mistakes: parsed.common_mistakes || [],
        say_this_not_that: parsed.say_this_not_that || [],
        answer_checking_rules: parsed.answer_checking_rules || [],
        explanation: parsed.explanation || null,
        exam_skill_tested: parsed.exam_skill_tested || null,
        command_word: parsed.command_word || bp.template.command_word,
        assessment_objective: parsed.assessment_objective || bp.template.assessment_objective,
        syllabus_content: parsed.syllabus_content || null,
        syllabus_skill: parsed.syllabus_skill || null,
        context: parsed.context || null,
        student_instructions: parsed.student_instructions || null,
        answer_space_type: parsed.answer_space_type || "lines",
        answer_space_lines: parsed.answer_space_lines || Math.max(2, bp.marks + 1),
        answer_space_placeholder: parsed.answer_space_placeholder || "Write your answer here...",
        formula_required: !!parsed.formula_required,
        formula_reference: parsed.formula_reference || null,
        diagram_required: !!parsed.diagram_required || bp.visual_required,
        visual_ready: !!parsed.visual_image_url,
        visual_type: parsed.visual_type || (bp.visual_required ? "diagram" : null),
        visual_title: parsed.visual_title || null,
        visual_prompt: parsed.visual_prompt || null,
        visual_labels: parsed.visual_labels || [],
        visual_image_url: parsed.visual_image_url || null,
        visual_svg: parsed.visual_svg || null,
        status: "needs_review",
        validation_status: "passed",
        validation_errors: [],
        sort_order: i + 1,
        generation_fingerprint: fingerprintFor(parsed),
        template_key: bp.template.template_key,
        syllabus_point_id: bp.syllabus_point._source === "legacy" ? bp.syllabus_point.id : null,
        syllabus_content_point_id: bp.syllabus_point._source === "exact" ? bp.syllabus_point.id : null,
        generation_run_id: runId,
        generated_by_provider: providerUsed || null,
        generated_by_model: modelUsed || null,
        created_by: user.id,
      };
      const { data: ins, error: insErr } = await admin
        .from("zscribe_questions")
        .insert(row)
        .select("*")
        .single();
      if (insErr) {
        rejections.push({ question_number: bp.question_number, reason: `db insert failed: ${insErr.message}`, raw: row });
      } else if (ins) {
        inserted.push(ins);
      }
    }

    // Persist rejections + finalize run
    if (rejections.length > 0 && runId) {
      await admin.from("question_generation_rejections").insert(
        rejections.map((r) => ({
          run_id: runId,
          question_number: r.question_number,
          reason: r.reason,
          raw_question: r.raw,
        })),
      );
    }
    if (runId) {
      await admin
        .from("question_generation_runs")
        .update({
          generated_count: inserted.length,
          rejected_count: rejections.length,
          provider: providerUsed || null,
          model: modelUsed || null,
          status: inserted.length === 0 ? "failed" : "completed",
          error_message: inserted.length === 0 ? "All questions failed validation. No bad questions were saved." : null,
        })
        .eq("id", runId);
    }

    if (inserted.length === 0) {
      return jsonResp({
        success: false,
        error: "Question generation failed quality check. No bad questions were saved.",
        requestedCount: count,
        generatedCount: 0,
        rejectedCount: rejections.length,
        rejectedReasons: rejections.map((r) => ({ q: r.question_number, reason: r.reason })),
        failedQualityReasons: rejections.map((r) => r.reason),
        provider: providerUsed,
        model: modelUsed,
        runId,
        subject, topic, subtopic,
      }, 200);
    }

    return jsonResp({
      success: true,
      count: inserted.length,
      requestedCount: count,
      generatedCount: inserted.length,
      rejectedCount: rejections.length,
      rejectedReasons: rejections.map((r) => ({ q: r.question_number, reason: r.reason })),
      failedQualityReasons: rejections.map((r) => r.reason),
      questions: inserted,
      provider: providerUsed,
      model: modelUsed,
      runId,
      subject, topic, subtopic,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResp({ success: false, error: `Server error: ${msg}` }, 500);
  }
});
