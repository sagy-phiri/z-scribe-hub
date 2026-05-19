/// <reference lib="deno.ns" />

// generate-questions — Questions Studio generator.
// Creates original examiner-style Z-Scribe questions one subtopic at a time.
// Stores model answer, marking scheme, explanation, and answer-checking rules.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  callWithFallback,
  type ChatMsg,
} from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) {
    try {
      return JSON.parse(fence[1]);
    } catch {
      // continue
    }
  }

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function sanitizeSvg(svg: string) {
  let cleaned = String(svg || "").trim();

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace(
      "<svg",
      '<svg xmlns="http://www.w3.org/2000/svg"',
    );
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

const QUESTION_SCHEMA = `{
  "questions": [
    {
      "question_title": "short clear title",
      "question_text": "full original exam-style question",
      "student_instructions": "short instruction shown above the answer space",

      "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
      "difficulty": "easy|medium|hard|challenge",
      "marks": 2,
      "time_limit_minutes": 2,

      "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
      "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate",
      "syllabus_skill": "specific syllabus skill or idea tested",
      "context": "the situation/context used in the question",

      "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
      "answer_space_lines": 4,
      "answer_space_placeholder": "Write your answer here...",

      "model_answer": "clear model answer used for marking",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why this scores" }
      ],
      "accepted_keywords": ["keywords or phrases that should earn marks"],
      "rejected_phrases": ["wrong/weak phrases that should not earn marks"],
      "common_mistakes": ["mistakes students commonly make"],
      "say_this_not_that": [
        {
          "dont_write": "weak answer",
          "write_this": "better exam wording",
          "why_it_scores": "reason it earns marks"
        }
      ],
      "answer_checking_rules": [
        {
          "rule": "what the marker should check",
          "marks": 1,
          "required": true
        }
      ],

      "exam_skill_tested": "what exam skill this question tests",
      "explanation": "explanation used after marking to teach the student",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "describe the visual needed if any",
        "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
        "svg_code": "",
        "labels": []
      }
    }
  ]
}`;

function buildMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.
Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim these are official ECoL questions.

Use examiner logic:
syllabus point + command word + context + marks + marking points = exam-style question.

Every question must be useful for:
1. student practice,
2. automated answer checking,
3. admin editing,
4. marking feedback.

Reply with VALID JSON ONLY.
No markdown fences.
No explanation outside JSON.`;

  const user = `Create ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals where useful: ${args.includeVisuals ? "yes" : "no"}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

Rules:
- Fill EVERY field.
- Do not leave empty important fields.
- Do not generate hints.
- This is a Questions Studio, so every question must include an answer space.
- The answer space must match the question type:
  - short recall: short_text or lines
  - explanation: paragraph or lines
  - calculation: working_space
  - diagram labelling: diagram
  - data/table questions: table or lines
- The marking_points, model_answer, accepted_keywords, rejected_phrases, common_mistakes, answer_checking_rules, and explanation are very important because they will be used later to check students' answers.
- Every question must have a command word.
- Every question must have an assessment objective.
- Marks must match the depth of the answer.
- Use unfamiliar contexts where useful.
- Include formulas only when needed.
- For questions that need a diagram, graph, table, flowchart, or labelled image, set diagram_required=true.
- If include visuals is yes and a simple SVG can help, include valid SVG in visual.svg_code.
- SVG must be simple, safe, educational, and must not contain scripts or external images.
- If no visual is needed, set visual.needed=false and svg_code="".
- Make questions ready for admin editing before publishing.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error:
          "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
      .maybeSingle();

    const isEditor =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow);

    if (!isEditor) {
      return json(403, {
        error: "Question Studio editor access required",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);
    const count = clamp(Number(body.count ?? 5), 1, 10);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "subject, topic and subtopic are required",
      });
    }

    if (!force) {
      const { data: existing } = await admin
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("created_at", { ascending: false });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          questions: existing,
          message:
            "Questions already exist for this subtopic. Use force=true to generate more.",
        });
      }
    }

    const { data: settings } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI is disabled in admin settings.",
      });
    }

    const priority: string[] | undefined =
      settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(
        r.provider,
        r.enabled &&
          (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now),
      );
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(
        buildMessages({
          subject,
          topic,
          subtopic,
          count,
          difficultyMix,
          questionType,
          includeVisuals,
        }),
        {
          priority,
          allowLovable,
          enabledMap,
          functionName: "generate-questions",
          userId: user.id,
          recordStatus: (provider, success, error) => {
            if (success) {
              admin
                .rpc("record_provider_success", { p_provider: provider })
                .then(() => {});
            } else {
              const msg = (error || "").toLowerCase();

              admin
                .rpc("record_provider_failure", {
                  p_provider: provider,
                  p_error: error || "error",
                  p_rate_limited: msg.includes("429") || msg.includes("rate"),
                  p_balance_issue:
                    msg.includes("402") ||
                    msg.includes("balance") ||
                    msg.includes("credit"),
                })
                .then(() => {});
            }
          },
        },
      );
    } catch (e) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_UNAVAILABLE",
        error: "All AI providers are temporarily unavailable. Try again later.",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_PARSE_ERROR",
        error: "AI returned an unparseable response. Try regenerating.",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    const rows = parsed.questions.map((q: any) => {
      const visual = q.visual || {};
      const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

      const marks = Number(q.marks || 1);
      const answerLines = Number(q.answer_space_lines || Math.max(3, marks + 1));

      return {
        subject,
        topic,
        subtopic,

        question_title: q.question_title || `${subtopic} Question`,
        question_text: q.question_text || "",
        student_instructions:
          q.student_instructions || "Answer the question in the space provided.",

        question_type: q.question_type || "short_answer",
        difficulty: q.difficulty || "medium",
        marks,
        time_limit_minutes: Number(q.time_limit_minutes || Math.max(1, marks)),

        assessment_objective: q.assessment_objective || "AO1 knowledge",
        command_word: q.command_word || "state",
        syllabus_skill: q.syllabus_skill || "",
        context: q.context || "",

        answer_space_type: q.answer_space_type || "lines",
        answer_space_lines: answerLines,
        answer_space_placeholder:
          q.answer_space_placeholder || "Write your answer here...",

        model_answer: q.model_answer || "",
        marking_points: ensureArray(q.marking_points),
        accepted_keywords: ensureArray(q.accepted_keywords),
        rejected_phrases: ensureArray(q.rejected_phrases),
        common_mistakes: ensureArray(q.common_mistakes),
        say_this_not_that: ensureArray(q.say_this_not_that),
        answer_checking_rules: ensureArray(q.answer_checking_rules),

        exam_skill_tested: q.exam_skill_tested || "",
        explanation: q.explanation || "",

        formula_required: Boolean(q.formula_required || false),
        formula_reference: q.formula_reference || "",
        diagram_required: Boolean(q.diagram_required || visual.needed || false),

        visual_prompt: visual.visual_prompt || "",
        visual_type: visual.visual_type || "none",
        visual_svg: svg,
        visual_image_url: "",
        visual_labels: ensureArray(visual.labels),

        status: "needs_review",
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

    const validRows = rows.filter((row: any) => row.question_text.trim().length > 0);

    if (validRows.length === 0) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI returned questions, but none had usable question text.",
      });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("zscribe_questions")
      .insert(validRows)
      .select();

    if (insertErr) {
      return json(500, {
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: chosen.provider,
        model: chosen.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      provider: chosen.provider,
      model: chosen.model,
      count: inserted?.length || 0,
      questions: inserted || validRows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});          "dont_write": "weak answer",
          "write_this": "better answer",
          "why_it_scores": "reason it earns marks"
        }
      ],

      "exam_skill_tested": "what the question is testing",
      "explanation": "why the answer is correct",
      "hint": "small hint without giving the full answer",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "describe the visual needed if any",
        "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
        "svg_code": "",
        "labels": []
      }
    }
  ]
}`;

function buildMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You are an expert LGCSE examiner-style question writer.
Create ORIGINAL questions only.
Do not copy ECoL past-paper wording.
Do not invent real paper references.
Do not say these are official ECoL questions.

Use examiner logic:
syllabus point + command word + context + marks + marking points = exam-style question.

Questions must test:
- AO1 knowledge and understanding
- AO2 application in new situations
- AO3 analysis, evaluation, data, practical skills where relevant

Reply with VALID JSON ONLY.
No markdown fences.
No commentary outside JSON.`;

  const user = `Create ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals/diagrams where useful: ${args.includeVisuals ? "yes" : "no"}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

Rules:
- Use the style and logic of LGCSE exam questions without copying official papers.
- Every question must have a clear command word.
- Every question must have an assessment objective.
- Every question must have marking points.
- Marks must match the depth of the answer.
- Use unfamiliar contexts where useful.
- Include accepted keywords.
- Include weak wording students should avoid.
- Include common mistakes.
- Include “say this, not that”.
- For calculation subtopics, include formula_required and formula_reference.
- For questions that need a diagram, graph, table, flowchart, or labelled image, set diagram_required=true.
- If include visuals is yes and a simple SVG can help, include valid SVG in visual.svg_code.
- SVG must be simple, safe, educational, and must not contain scripts or external images.
- If no visual is needed, set visual.needed=false and svg_code="".
- Do not add fake paper years or fake paper references.
- Make questions ready for admin editing before publishing.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error: "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (!user) return json(401, { error: "Unauthorized" });

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
      .maybeSingle();

    const isEditor =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow);

    if (!isEditor) {
      return json(403, {
        error: "Question Studio editor access required",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);
    const count = clamp(Number(body.count ?? 5), 1, 10);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "subject, topic and subtopic are required",
      });
    }

    if (!force) {
      const { data: existing } = await admin
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("created_at", { ascending: false });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          questions: existing,
          message: "Questions already exist for this subtopic. Use force=true to generate more.",
        });
      }
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI is disabled in admin settings.",
      });
    }

    const priority: string[] | undefined = settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(r.provider, r.enabled && (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now));
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(
        buildMessages({
          subject,
          topic,
          subtopic,
          count,
          difficultyMix,
          questionType,
          includeVisuals,
        }),
        {
          priority,
          allowLovable,
          enabledMap,
          functionName: "generate-questions",
          userId: user.id,
          recordStatus: (provider, success, error) => {
            if (success) {
              admin.rpc("record_provider_success", { p_provider: provider }).then(() => {});
            } else {
              const msg = (error || "").toLowerCase();

              admin
                .rpc("record_provider_failure", {
                  p_provider: provider,
                  p_error: error || "error",
                  p_rate_limited: msg.includes("429") || msg.includes("rate"),
                  p_balance_issue: msg.includes("402") || msg.includes("balance") || msg.includes("credit"),
                })
                .then(() => {});
            }
          },
        },
      );
    } catch (e) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_UNAVAILABLE",
        error: "All AI providers are temporarily unavailable. Try again later.",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_PARSE_ERROR",
        error: "AI returned an unparseable response. Try regenerating.",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    const rows = parsed.questions.map((q: any) => {
      const visual = q.visual || {};
      const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

      return {
        subject,
        topic,
        subtopic,

        question_title: q.question_title || `${subtopic} Question`,
        question_text: q.question_text || "",
        question_type: q.question_type || "short_answer",
        difficulty: q.difficulty || "medium",
        marks: Number(q.marks || 1),
        time_limit_minutes: Number(q.time_limit_minutes || Math.max(1, q.marks || 1)),

        assessment_objective: q.assessment_objective || "",
        command_word: q.command_word || "",
        syllabus_skill: q.syllabus_skill || "",
        context: q.context || "",

        model_answer: q.model_answer || "",
        marking_points: ensureArray(q.marking_points),
        accepted_keywords: ensureArray(q.accepted_keywords),
        rejected_phrases: ensureArray(q.rejected_phrases),
        common_mistakes: ensureArray(q.common_mistakes),
        say_this_not_that: ensureArray(q.say_this_not_that),

        exam_skill_tested: q.exam_skill_tested || "",
        explanation: q.explanation || "",
        hint: q.hint || "",

        formula_required: Boolean(q.formula_required || false),
        formula_reference: q.formula_reference || "",
        diagram_required: Boolean(q.diagram_required || visual.needed || false),

        visual_prompt: visual.visual_prompt || "",
        visual_type: visual.visual_type || "none",
        visual_svg: svg,
        visual_image_url: "",
        visual_labels: ensureArray(visual.labels),

        status: "needs_review",
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

    const validRows = rows.filter((row: any) => row.question_text.trim().length > 0);

    if (validRows.length === 0) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI returned questions, but none had usable question text.",
      });
    }

    const { data: inserted, error: insertErr } = await admin.from("zscribe_questions").insert(validRows).select();

    if (insertErr) {
      return json(500, {
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: chosen.provider,
        model: chosen.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    await admin
      .from("admin_activity_log")
      .insert({
        user_id: user.id,
        user_email: user.email,
        action_type: "questions_generated",
        target_table: "zscribe_questions",
        target_id: inserted?.[0]?.id || null,
        description: `Generated ${inserted?.length || 0} questions for ${subject} > ${topic} > ${subtopic}`,
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      provider: chosen.provider,
      model: chosen.model,
      count: inserted?.length || 0,
      questions: inserted || validRows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});
