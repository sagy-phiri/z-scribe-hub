/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, type ChatMsg } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";
const MAX_QUESTIONS = 20;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

type ProviderOptions = {
  priority?: string[];
  allowLovable?: boolean;
  enabledMap?: Map<string, boolean>;
  userId: string;
  admin: any;
};

function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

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

  const firstObject = text.indexOf("{");
  const lastObject = text.lastIndexOf("}");
  if (firstObject >= 0 && lastObject > firstObject) {
    try {
      return JSON.parse(text.slice(firstObject, lastObject + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function sanitizeSvg(svg: string) {
  let cleaned = String(svg || "").trim();

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

function normalizeQuestionType(value: string) {
  const v = value.toLowerCase();

  const allowed = [
    "multiple_choice",
    "short_answer",
    "structured",
    "essay",
    "calculation",
    "diagram_labeling",
    "data_response",
    "practical",
  ];

  return allowed.includes(v) ? v : "short_answer";
}

function normalizeDifficulty(value: string) {
  const v = value.toLowerCase();

  if (["easy", "medium", "hard", "challenge"].includes(v)) return v;

  return "medium";
}

function normalizeCommandWord(value: string, questionType: string) {
  const v = value.toLowerCase();

  const allowed = ["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"];

  if (allowed.includes(v)) return v;

  if (questionType === "calculation") return "calculate";
  if (questionType === "essay") return "explain";
  if (questionType === "diagram_labeling") return "label";

  return "state";
}

function answerSpaceFor(questionType: string, commandWord: string) {
  if (questionType === "calculation") return "working_space";
  if (questionType === "diagram_labeling") return "diagram";
  if (questionType === "essay") return "paragraph";

  if (["explain", "describe", "compare", "evaluate", "suggest"].includes(commandWord)) {
    return "paragraph";
  }

  return "paragraph";
}

function answerLinesFor(marks: number, answerSpaceType: string) {
  if (answerSpaceType === "short_text") return 2;
  if (answerSpaceType === "working_space") return Math.max(6, marks + 4);
  if (answerSpaceType === "diagram") return Math.max(6, marks + 4);
  if (answerSpaceType === "table") return Math.max(5, marks + 3);
  return Math.max(4, marks + 2);
}

function isFilledString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasNonEmptyArray(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}

function questionQualityScore(q: any) {
  let score = 0;

  if (isFilledString(q.question_text)) score++;
  if (isFilledString(q.syllabus_content)) score++;
  if (isFilledString(q.syllabus_skill)) score++;
  if (isFilledString(q.context)) score++;
  if (isFilledString(q.model_answer)) score++;
  if (hasNonEmptyArray(q.marking_points)) score++;
  if (hasNonEmptyArray(q.accepted_keywords)) score++;
  if (hasNonEmptyArray(q.rejected_phrases)) score++;
  if (hasNonEmptyArray(q.common_mistakes)) score++;
  if (hasNonEmptyArray(q.say_this_not_that)) score++;
  if (hasNonEmptyArray(q.answer_checking_rules)) score++;
  if (isFilledString(q.explanation)) score++;

  return score;
}

function isQuestionGoodEnough(q: any) {
  return questionQualityScore(q) >= 11;
}

const ONE_QUESTION_SCHEMA = `{
  "question_title": "Question 1",
  "question_text": "full original exam-style question",
  "student_instructions": "Answer the question in the space provided.",

  "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
  "difficulty": "easy|medium|hard|challenge",
  "marks": 2,
  "time_limit_minutes": 2,

  "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
  "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate",
  "syllabus_content": "the syllabus content being tested, in original wording",
  "syllabus_skill": "the exact skill students must show",
  "context": "the scenario or situation used in the question",

  "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
  "answer_space_lines": 4,
  "answer_space_placeholder": "Type your answer...",

  "model_answer": "clear complete model answer",
  "marking_points": [
    { "point": "marking point", "mark": 1, "note": "why this earns the mark" }
  ],
  "accepted_keywords": ["keyword or accepted phrase"],
  "rejected_phrases": ["wrong or weak phrase"],
  "common_mistakes": ["mistake students make"],
  "say_this_not_that": [
    {
      "dont_write": "weak answer",
      "write_this": "better exam wording",
      "why_it_scores": "reason it scores"
    }
  ],
  "answer_checking_rules": [
    {
      "rule": "what the marker must check",
      "marks": 1,
      "required": true
    }
  ],

  "exam_skill_tested": "exam skill being tested",
  "explanation": "teaching explanation shown after marking",

  "formula_required": false,
  "formula_reference": "",
  "diagram_required": false,

  "visual": {
    "needed": false,
    "visual_prompt": "",
    "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
    "svg_code": "",
    "labels": []
  },

  "question_format": "single|stem_parts",
  "question_stem": "",
  "stem_table": null,
  "question_parts": []
}`;

// If the question naturally splits into parts (a)(b)(c), the model should
// instead return question_format = "stem_parts" with:
//   question_stem: shared context (no part numbers inside)
//   question_parts: [
//     { "id":"a","label":"(a)","question_text":"...","marks":1,"answer_space_type":"short_text","model_answer":"...","marking_points":[...] }
//   ]
// and question_text should hold only the FIRST part (legacy fallback display).
// stem_table (optional) shape: {"columns":["..."], "rows":[["..."]]}

function buildOneQuestionMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  totalQuestions: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe's LGCSE Exam Question Engine.

You create ORIGINAL exam-style questions for LGCSE students in Lesotho.

Important:
- Do NOT copy ECoL past paper wording.
- Do NOT invent paper references.
- Do NOT say the question is official.
- Do NOT leave any field empty.
- Your output will be saved directly into a database for automatic marking.

Use examiner logic:
syllabus content + command word + context + marks + mark scheme = exam-style question.

Return valid JSON only.`;

  const user = `Create exactly ONE complete question.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.questionNumber} of ${args.totalQuestions}
Difficulty request: ${args.difficultyMix}
Question type request: ${args.questionType}
Include visuals if useful: ${args.includeVisuals ? "yes" : "no"}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

Strict requirements:
- question_title must be "Question ${args.questionNumber}".
- Fill syllabus_content.
- Fill syllabus_skill.
- Fill context.
- Fill model_answer.
- Fill marking_points with enough points to match the marks.
- Fill accepted_keywords.
- Fill rejected_phrases.
- Fill common_mistakes.
- Fill say_this_not_that.
- Fill answer_checking_rules.
- Fill explanation.
- Do not include hints.
- If this is a calculation question, use a real formula and set formula_required true.
- If no formula is needed, formula_required false and formula_reference "".
- If no visual is needed, visual.needed false and svg_code "".
- Make the question different from common textbook examples.
- Make it suitable for a student to type an answer in the answer box.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function buildRepairMessages(args: {
  question: any;
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
}): ChatMsg[] {
  const system = `You repair incomplete exam questions.

Return valid JSON only.
Do not leave empty fields.
Do not copy official exam wording.`;

  const user = `Repair this question so it becomes a complete Z-Scribe LGCSE exam-style question.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.questionNumber}

Current incomplete question:
${JSON.stringify(args.question, null, 2)}

Return this complete JSON object only:
${ONE_QUESTION_SCHEMA}

Repair rules:
- question_title must be "Question ${args.questionNumber}".
- Fill every empty field.
- marking_points must not be empty.
- accepted_keywords must not be empty.
- rejected_phrases must not be empty.
- common_mistakes must not be empty.
- say_this_not_that must not be empty.
- answer_checking_rules must not be empty.
- syllabus_content, syllabus_skill, context, model_answer and explanation must not be empty.
- Marks must match the marking points.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function createEmergencyQuestion(args: {
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  difficulty: string;
  questionType: string;
}) {
  const questionType = normalizeQuestionType(args.questionType);
  const commandWord = questionType === "calculation" ? "calculate" : "explain";
  const marks = questionType === "calculation" ? 3 : 2;
  const answerSpaceType = answerSpaceFor(questionType, commandWord);

  return {
    question_title: `Question ${args.questionNumber}`,
    question_text:
      commandWord === "calculate"
        ? `A student investigates ${args.subtopic}. Calculate or explain the result using the correct idea from ${args.topic}.`
        : `Explain one important idea about ${args.subtopic}.`,
    student_instructions: "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: normalizeDifficulty(args.difficulty),
    marks,
    time_limit_minutes: marks,

    assessment_objective: "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: `${args.subtopic} under ${args.topic} in ${args.subject}.`,
    syllabus_skill: `Use correct scientific knowledge and keywords about ${args.subtopic}.`,
    context: `This question tests understanding of ${args.subtopic} in a simple LGCSE-style situation.`,

    answer_space_type: answerSpaceType,
    answer_space_lines: answerLinesFor(marks, answerSpaceType),
    answer_space_placeholder: "Type your answer...",

    model_answer: `A correct answer should explain ${args.subtopic} accurately using relevant keywords from ${args.topic}.`,
    marking_points: [
      {
        point: `States or explains a correct idea about ${args.subtopic}.`,
        mark: 1,
        note: "The idea must be accurate and relevant.",
      },
      {
        point: "Uses correct scientific wording or gives a relevant example.",
        mark: 1,
        note: "The answer must be specific enough to earn the mark.",
      },
    ],
    accepted_keywords: [args.subtopic, args.topic, "correct explanation"],
    rejected_phrases: ["vague answer", "irrelevant answer", "incorrect scientific wording"],
    common_mistakes: [
      "Not answering the command word.",
      "Giving a general answer that is not linked to the subtopic.",
      "Leaving out key terms.",
    ],
    say_this_not_that: [
      {
        dont_write: "It changes.",
        write_this: `Explain exactly how or why ${args.subtopic} changes or works.`,
        why_it_scores: "It gives a clear idea that can be matched to a mark.",
      },
    ],
    answer_checking_rules: [
      {
        rule: `Check for one correct idea about ${args.subtopic}.`,
        marks: 1,
        required: true,
      },
      {
        rule: "Check for correct scientific wording or a relevant example.",
        marks: 1,
        required: false,
      },
    ],

    exam_skill_tested: `Explaining ${args.subtopic}`,
    explanation: `This question checks whether the student understands ${args.subtopic} and can express the idea clearly using correct exam wording.`,

    formula_required: questionType === "calculation",
    formula_reference:
      questionType === "calculation"
        ? "Use the relevant formula for this subtopic if numerical values are provided."
        : "",
    diagram_required: false,

    visual: {
      needed: false,
      visual_prompt: "",
      visual_type: "none",
      svg_code: "",
      labels: [],
    },
  };
}

function normalizeForDatabase(args: {
  raw: any;
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  provider: string;
  model: string;
  userId: string;
}) {
  const q = args.raw || {};
  const visual = q.visual || {};

  const questionType = normalizeQuestionType(clean(q.question_type));
  const commandWord = normalizeCommandWord(clean(q.command_word), questionType);
  const marks = clamp(Number(q.marks || 2), 1, 12);
  const answerSpaceType = clean(q.answer_space_type) || answerSpaceFor(questionType, commandWord);

  const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

  return {
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,

    question_title: `Question ${args.questionNumber}`,
    question_text: stripBadText(clean(q.question_text)) || `Answer this question about ${args.subtopic}.`,
    student_instructions: clean(q.student_instructions) || "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: normalizeDifficulty(clean(q.difficulty)),
    marks,
    time_limit_minutes: clamp(Number(q.time_limit_minutes || marks), 1, 30),

    assessment_objective: clean(q.assessment_objective) || "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: clean(q.syllabus_content) || `${args.subtopic} under ${args.topic} in ${args.subject}.`,
    syllabus_skill: clean(q.syllabus_skill) || `Use correct knowledge and exam wording for ${args.subtopic}.`,
    context: clean(q.context) || `This question is based on ${args.subtopic}.`,

    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(q.answer_space_lines || answerLinesFor(marks, answerSpaceType)), 1, 20),
    answer_space_placeholder: clean(q.answer_space_placeholder) || "Type your answer...",

    model_answer:
      clean(q.model_answer) ||
      `A correct answer should answer "${commandWord}" using correct information about ${args.subtopic}.`,
    marking_points: ensureArray(q.marking_points),
    accepted_keywords: ensureArray(q.accepted_keywords),
    rejected_phrases: ensureArray(q.rejected_phrases),
    common_mistakes: ensureArray(q.common_mistakes),
    say_this_not_that: ensureArray(q.say_this_not_that),
    answer_checking_rules: ensureArray(q.answer_checking_rules),

    exam_skill_tested: clean(q.exam_skill_tested) || `${commandWord} knowledge of ${args.subtopic}`,
    explanation:
      clean(q.explanation) ||
      `This question tests ${args.subtopic}. A good answer uses the correct command word, key terms, and enough detail for the marks.`,

    formula_required: Boolean(q.formula_required || questionType === "calculation"),
    formula_reference:
      clean(q.formula_reference) ||
      (questionType === "calculation" ? "Use the relevant formula for this subtopic." : ""),
    diagram_required: Boolean(q.diagram_required || visual.needed || false),

    visual_prompt: clean(visual.visual_prompt || q.visual_prompt),
    visual_type: clean(visual.visual_type || q.visual_type) || "none",
    visual_svg: svg,
    visual_image_url: clean(q.visual_image_url),
    visual_labels: ensureArray(visual.labels || q.visual_labels),

    question_format: ["single", "stem_parts"].includes(clean(q.question_format)) ? clean(q.question_format) : (Array.isArray(q.question_parts) && q.question_parts.length > 0 ? "stem_parts" : "single"),
    question_stem: stripBadText(clean(q.question_stem)),
    question_parts: Array.isArray(q.question_parts)
      ? q.question_parts.map((p: any, i: number) => ({
          id: clean(p?.id) || String.fromCharCode(97 + i),
          label: clean(p?.label) || `(${String.fromCharCode(97 + i)})`,
          question_text: stripBadText(clean(p?.question_text)),
          marks: clamp(Number(p?.marks || 1), 1, 12),
          answer_space_type: clean(p?.answer_space_type) || "paragraph",
          answer_space_lines: clamp(Number(p?.answer_space_lines || 3), 1, 20),
          placeholder: clean(p?.placeholder) || "Type your answer...",
          model_answer: clean(p?.model_answer),
          marking_points: ensureArray(p?.marking_points),
        }))
      : [],
    stem_table: q.stem_table && typeof q.stem_table === "object" ? q.stem_table : null,

    status: "needs_review",
    generated_by_provider: args.provider,
    generated_by_model: args.model,
    created_by: args.userId,
    updated_at: new Date().toISOString(),
  };
}

/** Remove markdown images, base64 data URIs and bracketed [Visual:] junk. */
function stripBadText(s: string): string {
  if (!s) return "";
  return String(s)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+/g, "")
    .replace(/\[\s*(Visual|Diagram|Image|Figure)\s*[:\-][^\]]*\]/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function callAI(messages: ChatMsg[], opts: ProviderOptions) {
  return await callWithFallback(messages, {
    priority: opts.priority,
    allowLovable: opts.allowLovable,
    enabledMap: opts.enabledMap,
    functionName: "generate-questions",
    userId: opts.userId,
    recordStatus: (provider, success, error) => {
      if (success) {
        opts.admin.rpc("record_provider_success", { p_provider: provider }).then(() => {});
      } else {
        const msg = (error || "").toLowerCase();

        opts.admin
          .rpc("record_provider_failure", {
            p_provider: provider,
            p_error: error || "error",
            p_rate_limited: msg.includes("429") || msg.includes("rate"),
            p_balance_issue: msg.includes("402") || msg.includes("balance") || msg.includes("credit"),
          })
          .then(() => {});
      }
    },
  });
}

async function generateOneQuestion(args: {
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  totalQuestions: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
  providerOpts: ProviderOptions;
}) {
  let provider = "fallback";
  let model = "fallback";

  try {
    const first = await callAI(
      buildOneQuestionMessages({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        totalQuestions: args.totalQuestions,
        difficultyMix: args.difficultyMix,
        questionType: args.questionType,
        includeVisuals: args.includeVisuals,
      }),
      args.providerOpts,
    );

    provider = first.provider;
    model = first.model;

    let parsed = safeJSON(first.text);

    if (!parsed) {
      throw new Error("AI returned invalid JSON");
    }

    if (!isQuestionGoodEnough(parsed)) {
      const repair = await callAI(
        buildRepairMessages({
          question: parsed,
          subject: args.subject,
          topic: args.topic,
          subtopic: args.subtopic,
          questionNumber: args.questionNumber,
        }),
        args.providerOpts,
      );

      provider = `${provider}, ${repair.provider}`;
      model = `${model}, ${repair.model}`;

      const repaired = safeJSON(repair.text);

      if (repaired && isQuestionGoodEnough(repaired)) {
        parsed = repaired;
      }
    }

    if (!isQuestionGoodEnough(parsed)) {
      parsed = createEmergencyQuestion({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        difficulty: args.difficultyMix,
        questionType: args.questionType,
      });

      provider = `${provider}, emergency_fill`;
      model = `${model}, emergency_fill`;
    }

    return { question: parsed, provider, model };
  } catch (e) {
    console.error(`Question ${args.questionNumber} generation failed:`, e);

    return {
      question: createEmergencyQuestion({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        difficulty: args.difficultyMix,
        questionType: args.questionType,
      }),
      provider: "emergency_fallback",
      model: "emergency_fallback",
    };
  }
}

async function getCurrentUser(admin: any, authHeader: string) {
  const token = authHeader.replace("Bearer ", "");
  const {
    data: { user },
  } = await admin.auth.getUser(token);

  return user;
}

async function isQuestionEditor(admin: any, user: any) {
  const email = user.email?.toLowerCase() || "";

  const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

  const { data: roleRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
    .maybeSingle();

  return {
    allowed:
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow),
    email,
    profileRole: profile?.role || null,
  };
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
        error: "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const user = await getCurrentUser(admin, authHeader);

    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const permission = await isQuestionEditor(admin, user);

    if (!permission.allowed) {
      return json(403, {
        error: "Question Studio editor access required",
        email: permission.email,
        profile_role: permission.profileRole,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);

    const requestedCount = clamp(Number(body.count ?? 5), 1, MAX_QUESTIONS);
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
        .order("created_at", { ascending: true });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          requestedCount,
          count: existing.length,
          questions: existing,
          message: "Questions already exist for this subtopic. Use force=true to replace them.",
        });
      }
    }

    if (force) {
      const { error: deleteError } = await admin
        .from("zscribe_questions")
        .delete()
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic);

      if (deleteError) {
        return json(500, {
          error: `Could not clear old questions: ${deleteError.message}`,
        });
      }
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        count: 0,
        requestedCount,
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

    const providerOpts: ProviderOptions = {
      priority,
      allowLovable: settings?.lovable_ai_fallback_enabled !== false,
      enabledMap,
      userId: user.id,
      admin,
    };

    const rows: any[] = [];
    const providerList: string[] = [];
    const modelList: string[] = [];

    for (let i = 1; i <= requestedCount; i++) {
      const result = await generateOneQuestion({
        subject,
        topic,
        subtopic,
        questionNumber: i,
        totalQuestions: requestedCount,
        difficultyMix,
        questionType,
        includeVisuals,
        providerOpts,
      });

      providerList.push(result.provider);
      modelList.push(result.model);

      const row = normalizeForDatabase({
        raw: result.question,
        subject,
        topic,
        subtopic,
        questionNumber: i,
        provider: result.provider,
        model: result.model,
        userId: user.id,
      });

      rows.push(row);
    }

    const { data: inserted, error: insertErr } = await admin.from("zscribe_questions").insert(rows).select();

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
        provider: [...new Set(providerList)].join(", "),
        model: [...new Set(modelList)].join(", "),
        subject,
        topic,
        subtopic,
        estimated_tokens: null,
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      requestedCount,
      count: inserted?.length || rows.length,
      provider: [...new Set(providerList)].join(", "),
      model: [...new Set(modelList)].join(", "),
      questions: inserted || rows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});
