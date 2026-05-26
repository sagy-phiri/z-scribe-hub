/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";
const MAX_QUESTIONS = 20;

const DEFAULT_PROVIDER_PRIORITY = [
  "qwen",
  "dashscope",
  "groq",
  "openrouter",
  "mistral",
  "gemini",
  "openai",
  "cohere",
  "deepseek",
  "fireworks",
  "cerebras",
  "together",
  "huggingface",
  "nvidia",
  "lovable",
];

type GeneratedQuestion = Record<string, any>;

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function ensureArray(value: unknown): any[] {
  if (Array.isArray(value)) return value;

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [value.trim()];
    }
  }

  return [];
}

function normalizePriority(value: unknown): string[] {
  if (Array.isArray(value) && value.length > 0) {
    return value.map((v) => clean(v).toLowerCase()).filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.map((v) => clean(v).toLowerCase()).filter(Boolean);
      }
    } catch {
      return value
        .split(",")
        .map((v) => clean(v).toLowerCase())
        .filter(Boolean);
    }
  }

  return DEFAULT_PROVIDER_PRIORITY;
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

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function sanitizeSvg(svg: string) {
  let cleaned = clean(svg);

  if (!cleaned) return "";

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");
  cleaned = cleaned.replace(/\shref="javascript:[^"]*"/gi, "");
  cleaned = cleaned.replace(/\shref='javascript:[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";
  if (cleaned.includes(">...</")) return "";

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
    "stem_parts",
  ];

  if (allowed.includes(v)) return v;

  if (v.includes("calculation")) return "calculation";
  if (v.includes("diagram")) return "diagram_labeling";
  if (v.includes("stem")) return "stem_parts";
  if (v.includes("structured")) return "structured";

  return "short_answer";
}

function normalizeDifficulty(value: string) {
  const v = value.toLowerCase();

  if (["easy", "medium", "hard", "challenge"].includes(v)) return v;

  return "medium";
}

function normalizeCommandWord(value: string, questionType: string) {
  const v = value.toLowerCase();

  const allowed = ["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate", "label"];

  if (allowed.includes(v)) return v;

  if (questionType === "calculation") return "calculate";
  if (questionType === "diagram_labeling") return "label";
  if (questionType === "essay") return "explain";

  return "state";
}

function answerSpaceFor(questionType: string, commandWord: string) {
  if (questionType === "calculation") return "working_space";
  if (questionType === "diagram_labeling") return "diagram";
  if (questionType === "stem_parts") return "paragraph";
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

function hasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasArray(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}

function qualityScore(q: any) {
  let score = 0;

  if (hasText(q.question_text)) score++;
  if (hasText(q.syllabus_content)) score++;
  if (hasText(q.syllabus_skill)) score++;
  if (hasText(q.context)) score++;
  if (hasText(q.model_answer)) score++;
  if (hasArray(q.marking_points)) score++;
  if (hasArray(q.accepted_keywords)) score++;
  if (hasArray(q.rejected_phrases)) score++;
  if (hasArray(q.common_mistakes)) score++;
  if (hasArray(q.say_this_not_that)) score++;
  if (hasArray(q.answer_checking_rules)) score++;
  if (hasText(q.explanation)) score++;

  return score;
}

function isGoodEnough(q: any) {
  return qualityScore(q) >= 10;
}

function buildVisualPrompt(args: {
  subject: string;
  topic: string;
  subtopic: string;
  visualType: string;
  visualTitle: string;
  visualPrompt: string;
}) {
  if (clean(args.visualPrompt)) return clean(args.visualPrompt);

  if (!args.visualType || args.visualType === "none") return "";

  return `Create a clean educational ${args.visualType} for LGCSE ${args.subject}. Topic: ${args.topic}. Subtopic: ${args.subtopic}. Title: ${args.visualTitle || args.subtopic}. Use a white background, clear labels, exam-revision style, neat layout, and make it easy for students to understand and answer exam questions.`;
}

function makePartText(parts: any[]) {
  if (!parts.length) return "";

  return parts
    .map((part, index) => {
      const label = clean(part.label) || String.fromCharCode(65 + index);
      const text = clean(part.question_text || part.questionText || part.text);
      const marks = Number(part.marks || part.mark || 1);

      return `${label}. ${text} [${marks}]`;
    })
    .filter((x) => x.trim().length > 3)
    .join("\n\n");
}

function normalizeParts(rawParts: any[], fallbackQuestion: string, totalMarks: number) {
  const parts =
    rawParts.length > 0
      ? rawParts
      : [
          {
            label: "A",
            question_text: fallbackQuestion,
            marks: totalMarks,
          },
        ];

  return parts.map((part, index) => {
    const label = clean(part.label) || String.fromCharCode(65 + index);
    const marks = Math.max(Number(part.marks || part.mark || 1), 1);

    return {
      label,
      question_text:
        clean(part.question_text || part.questionText || part.text) ||
        `Answer part ${label} using the information given in the stem.`,
      marks,
      command_word: clean(part.command_word || part.commandWord) || "explain",
      model_answer: clean(part.model_answer || part.modelAnswer) || "",
      marking_points: ensureArray(part.marking_points || part.markingPoints),
      answer_checking_rules: ensureArray(part.answer_checking_rules || part.answerCheckingRules),
    };
  });
}

function emergencyQuestion(args: {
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

  const questionText =
    commandWord === "calculate"
      ? `A student investigates ${args.subtopic}. Calculate the required value using the correct method and include the correct unit.`
      : `Explain one important idea about ${args.subtopic}.`;

  return {
    question_title: `Question ${args.questionNumber}`,
    question_stem: "",
    question_text: questionText,
    question_parts: [],
    student_instructions: "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: normalizeDifficulty(args.difficulty),
    marks,
    time_limit_minutes: marks,

    assessment_objective: "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: `${args.subtopic} under ${args.topic} in ${args.subject}.`,
    syllabus_skill: `Use correct subject knowledge and exam wording about ${args.subtopic}.`,
    context: `This question tests understanding of ${args.subtopic}.`,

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
        point: "Uses correct subject wording or gives a relevant example.",
        mark: 1,
        note: "The answer must be specific enough to earn the mark.",
      },
    ],
    accepted_keywords: [args.subtopic, args.topic, "correct explanation"],
    rejected_phrases: ["vague answer", "irrelevant answer", "incorrect wording"],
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
        rule: "Check for correct wording or a relevant example.",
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
    visual_ready: false,
    visual_type: "none",
    visual_title: "",
    visual_prompt: "",
    visual_image_url: "",
    visual_svg: "",
    visual_labels: [],
  };
}

const ONE_QUESTION_SCHEMA = `{
  "question_title": "Question 1",
  "question_stem": "shared stem or scenario text if the question has parts, otherwise empty string",
  "question_text": "the main question text, or combined A/B/C text if multipart",
  "question_parts": [
    {
      "label": "A",
      "question_text": "part A question text",
      "marks": 2,
      "command_word": "describe",
      "model_answer": "model answer for this part",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why it scores" }
      ],
      "answer_checking_rules": [
        { "rule": "what to check", "marks": 1, "required": true }
      ]
    }
  ],
  "student_instructions": "Answer all parts in the space provided.",

  "question_type": "short_answer|structured|calculation|diagram_labeling|data_response|practical|stem_parts",
  "difficulty": "easy|medium|hard|challenge",
  "marks": 4,
  "time_limit_minutes": 4,

  "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
  "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate|label",
  "syllabus_content": "the syllabus idea being tested",
  "syllabus_skill": "the skill students must show",
  "context": "scenario/context used in the question",

  "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
  "answer_space_lines": 5,
  "answer_space_placeholder": "Type your answer...",

  "model_answer": "complete model answer",
  "marking_points": [
    { "point": "marking point", "mark": 1, "note": "why this earns the mark" }
  ],
  "accepted_keywords": ["keyword"],
  "rejected_phrases": ["wrong or weak phrase"],
  "common_mistakes": ["mistake students make"],
  "say_this_not_that": [
    {
      "dont_write": "weak answer",
      "write_this": "better answer",
      "why_it_scores": "reason"
    }
  ],
  "answer_checking_rules": [
    {
      "rule": "what the marker must check",
      "marks": 1,
      "required": true
    }
  ],

  "exam_skill_tested": "exam skill",
  "explanation": "feedback explanation after marking",

  "formula_required": false,
  "formula_reference": "",

  "diagram_required": true,
  "visual_ready": false,
  "visual_type": "labelled_diagram|table|comparison|graph|flowchart|process|formula|none",
  "visual_title": "short visual title",
  "visual_prompt": "detailed prompt to create the required image/diagram later",
  "visual_labels": ["label 1", "label 2"],
  "visual_image_url": "",
  "visual_svg": ""
}`;

function buildQuestionMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  totalQuestions: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}) {
  return [
    {
      role: "system",
      content: `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.

Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim questions are official ECoL questions.

Use examiner logic:
syllabus content + command word + context + marks + marking scheme = exam-style question.

Return VALID JSON ONLY. No markdown. No text outside JSON.`,
    },
    {
      role: "user",
      content: `Create exactly ONE complete question.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.questionNumber} of ${args.totalQuestions}
Difficulty request: ${args.difficultyMix}
Question type request: ${args.questionType}
Include visual prompt if useful: ${args.includeVisuals ? "yes" : "no"}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

STRICT RULES:
- question_title must be "Question ${args.questionNumber}".
- question_text must NEVER be empty.
- If the question has A/B/C parts:
  - fill question_stem
  - fill question_parts
  - also fill question_text with the combined part text so the frontend never shows "No question text yet".
- If question_parts exist, every part must have question_text.
- Fill model_answer.
- Fill marking_points.
- Fill accepted_keywords.
- Fill rejected_phrases.
- Fill common_mistakes.
- Fill say_this_not_that.
- Fill answer_checking_rules.
- Fill syllabus_content.
- Fill syllabus_skill.
- Fill context.
- Fill explanation.
- If a diagram/image is useful, do NOT create the image. Instead fill visual_prompt with a detailed prompt I can copy and paste into an image generator.
- visual_prompt must be detailed and specific, not vague.
- If no visual is needed, set diagram_required false, visual_type "none", visual_prompt "", visual_title "".
- For calculation questions, formula_required must be true and formula_reference must be filled.
- Do not include hints.`,
    },
  ];
}

function buildRepairMessages(args: {
  question: any;
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
}) {
  return [
    {
      role: "system",
      content: "You repair incomplete exam questions. Return valid JSON only. Do not leave important fields empty.",
    },
    {
      role: "user",
      content: `Repair this Z-Scribe LGCSE question.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.questionNumber}

Current question:
${JSON.stringify(args.question, null, 2)}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

Repair rules:
- question_title must be "Question ${args.questionNumber}".
- question_text must not be empty.
- If there are A/B/C parts, each part must have question_text.
- If there is a stem, create a clear combined question_text from all parts.
- Fill marking side completely.
- Fill visual_prompt if a diagram/image is needed.
- Never return placeholder fields.`,
    },
  ];
}

function normalizeForDb(args: {
  raw: any;
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  provider: string;
  model: string;
  userId: string;
}) {
  const raw = args.raw || {};

  const questionType = normalizeQuestionType(clean(raw.question_type));
  const commandWord = normalizeCommandWord(clean(raw.command_word), questionType);
  const marks = clamp(Number(raw.marks || 2), 1, 20);
  const answerSpaceType = clean(raw.answer_space_type) || answerSpaceFor(questionType, commandWord);

  const rawParts = ensureArray(raw.question_parts);
  const questionStem = clean(raw.question_stem || raw.stem || raw.stem_text);

  let questionParts = normalizeParts(rawParts, clean(raw.question_text), marks);

  let combinedPartText = makePartText(questionParts);
  let questionText = clean(raw.question_text);

  if (!questionText && combinedPartText) {
    questionText = combinedPartText;
  }

  if (questionText && questionText.toLowerCase().includes("no question text")) {
    questionText = combinedPartText || "";
  }

  if (!questionText) {
    questionText = `Answer this question about ${args.subtopic}.`;
  }

  if (questionType === "stem_parts" && questionParts.length === 0) {
    questionParts = normalizeParts([], questionText, marks);
    combinedPartText = makePartText(questionParts);
  }

  if (questionParts.length > 0 && combinedPartText) {
    questionText = combinedPartText;
  }

  const visualType = clean(raw.visual_type || raw.visualType) || "none";
  const visualTitle = clean(raw.visual_title || raw.visualTitle);
  const visualPrompt = buildVisualPrompt({
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,
    visualType,
    visualTitle,
    visualPrompt: clean(raw.visual_prompt || raw.visualPrompt),
  });

  const diagramRequired = Boolean(
    raw.diagram_required || raw.diagramRequired || (visualType && visualType !== "none" && visualPrompt),
  );

  return {
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,

    question_title: `Question ${args.questionNumber}`,
    question_stem: questionStem,
    question_text: questionText,
    question_parts: questionParts,

    student_instructions:
      clean(raw.student_instructions) ||
      (questionParts.length > 0
        ? "Answer all parts in the space provided. Write clearly and concisely."
        : "Answer the question in the space provided."),

    question_type: questionType,
    difficulty: normalizeDifficulty(clean(raw.difficulty)),
    marks,
    time_limit_minutes: clamp(Number(raw.time_limit_minutes || marks), 1, 40),

    assessment_objective: clean(raw.assessment_objective) || "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: clean(raw.syllabus_content) || `${args.subtopic} under ${args.topic} in ${args.subject}.`,
    syllabus_skill: clean(raw.syllabus_skill) || `Use correct knowledge and exam wording for ${args.subtopic}.`,
    context: clean(raw.context) || `This question is based on ${args.subtopic}.`,

    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(raw.answer_space_lines || answerLinesFor(marks, answerSpaceType)), 1, 20),
    answer_space_placeholder: clean(raw.answer_space_placeholder) || "Type your answer...",

    model_answer:
      clean(raw.model_answer) ||
      `A correct answer should answer "${commandWord}" using accurate information about ${args.subtopic}.`,
    marking_points: ensureArray(raw.marking_points),
    accepted_keywords: ensureArray(raw.accepted_keywords),
    rejected_phrases: ensureArray(raw.rejected_phrases),
    common_mistakes: ensureArray(raw.common_mistakes),
    say_this_not_that: ensureArray(raw.say_this_not_that),
    answer_checking_rules: ensureArray(raw.answer_checking_rules),

    exam_skill_tested: clean(raw.exam_skill_tested) || `${commandWord} knowledge of ${args.subtopic}`,
    explanation:
      clean(raw.explanation) ||
      `This question tests ${args.subtopic}. A good answer uses the correct command word, key terms, and enough detail for the marks.`,

    formula_required: Boolean(raw.formula_required) || questionType === "calculation",
    formula_reference:
      clean(raw.formula_reference) ||
      (questionType === "calculation" ? "Use the relevant formula for this subtopic." : ""),

    diagram_required: diagramRequired,
    visual_ready: Boolean(raw.visual_ready || false),
    visual_type: diagramRequired ? visualType : "none",
    visual_title: diagramRequired ? visualTitle || `${args.subtopic} visual` : "",
    visual_prompt: diagramRequired ? visualPrompt : "",
    visual_image_url: clean(raw.visual_image_url),
    visual_svg: sanitizeSvg(clean(raw.visual_svg)),
    visual_labels: ensureArray(raw.visual_labels),

    status: "needs_review",
    generated_by_provider: args.provider,
    generated_by_model: args.model,
    created_by: args.userId,
    updated_at: new Date().toISOString(),
  };
}

async function recordProviderStatus(args: {
  admin: ReturnType<typeof createClient>;
  provider: string;
  success: boolean;
  error?: string;
}) {
  const { admin, provider, success, error } = args;

  if (!provider) return;

  try {
    if (success) {
      await admin.rpc("record_provider_success", {
        p_provider: provider,
      });
      return;
    }

    const msg = (error || "").toLowerCase();

    await admin.rpc("record_provider_failure", {
      p_provider: provider,
      p_error: error || "error",
      p_rate_limited: msg.includes("429") || msg.includes("rate") || msg.includes("quota") || msg.includes("limit"),
      p_balance_issue:
        msg.includes("402") ||
        msg.includes("balance") ||
        msg.includes("credit") ||
        msg.includes("billing") ||
        msg.includes("insufficient"),
    });
  } catch (rpcError) {
    console.error("Provider status RPC failed:", rpcError);
  }
}

async function isAdminUser(admin: ReturnType<typeof createClient>, user: any) {
  const email = user.email?.toLowerCase() || "";

  if (email === SUPER_ADMIN_EMAIL) {
    return true;
  }

  const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

  if (
    profile?.role === "super_admin" ||
    profile?.role === "admin" ||
    profile?.role === "content_editor" ||
    profile?.role === "question_editor"
  ) {
    return true;
  }

  const { data: roleRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["super_admin", "admin", "content_editor", "question_editor"])
    .maybeSingle();

  return Boolean(roleRow);
}

async function generateOne(args: {
  admin: ReturnType<typeof createClient>;
  userId: string;
  subject: string;
  topic: string;
  subtopic: string;
  questionNumber: number;
  totalQuestions: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
  priority: string[];
  allowLovable: boolean;
  enabledMap: Map<string, boolean>;
}) {
  let provider = "fallback";
  let model = "fallback";

  try {
    const chosen = await callWithFallback(
      buildQuestionMessages({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        totalQuestions: args.totalQuestions,
        difficultyMix: args.difficultyMix,
        questionType: args.questionType,
        includeVisuals: args.includeVisuals,
      }),
      {
        functionName: "generate-questions",
        userId: args.userId,
        priority: args.priority,
        allowLovable: args.allowLovable,
        enabledMap: args.enabledMap,
        recordStatus: (provider: string, success: boolean, error?: string) => {
          recordProviderStatus({
            admin: args.admin,
            provider,
            success,
            error,
          });
        },
      },
    );

    provider = chosen.provider || "ai-router";
    model = chosen.model || "unknown";

    let parsed = safeJSON(chosen.text);

    if (!parsed || typeof parsed !== "object") {
      throw new Error("AI returned invalid JSON");
    }

    if (!isGoodEnough(parsed) || !clean(parsed.question_text)) {
      const repaired = await callWithFallback(
        buildRepairMessages({
          question: parsed,
          subject: args.subject,
          topic: args.topic,
          subtopic: args.subtopic,
          questionNumber: args.questionNumber,
        }),
        {
          functionName: "generate-questions-repair",
          userId: args.userId,
          priority: args.priority,
          allowLovable: args.allowLovable,
          enabledMap: args.enabledMap,
          recordStatus: (provider: string, success: boolean, error?: string) => {
            recordProviderStatus({
              admin: args.admin,
              provider,
              success,
              error,
            });
          },
        },
      );

      provider = `${provider},${repaired.provider || "repair"}`;
      model = `${model},${repaired.model || "repair"}`;

      const repairedJson = safeJSON(repaired.text);

      if (repairedJson && typeof repairedJson === "object") {
        parsed = repairedJson;
      }
    }

    if (!parsed || !clean(parsed.question_text)) {
      parsed = emergencyQuestion({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        difficulty: args.difficultyMix,
        questionType: args.questionType,
      });

      provider = `${provider}, emergency`;
      model = `${model}, emergency`;
    }

    return { raw: parsed, provider, model };
  } catch (e) {
    console.error(`Question ${args.questionNumber} failed:`, e);

    return {
      raw: emergencyQuestion({
        subject: args.subject,
        topic: args.topic,
        subtopic: args.subtopic,
        questionNumber: args.questionNumber,
        difficulty: args.difficultyMix,
        questionType: args.questionType,
      }),
      provider: isCreditsExhaustedError(e) ? "credits-exhausted-local-fallback" : "local-fallback",
      model: "local-fallback",
    };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        {
          success: false,
          error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
        },
        500,
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (userError || !user) {
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const allowed = await isAdminUser(admin, user);

    if (!allowed) {
      return jsonResponse(
        {
          success: false,
          error: "Questions Studio admin access required",
          email: user.email || null,
        },
        403,
      );
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject);
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);
    const requestedCount = clamp(Number(body.count ?? 5), 1, MAX_QUESTIONS);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);

    if (!subject || !topic || !subtopic) {
      return jsonResponse(
        {
          success: false,
          error: "Missing subject, topic, or subtopic",
        },
        400,
      );
    }

    if (force) {
      const { error: deleteError } = await admin
        .from("zscribe_questions")
        .delete()
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic);

      if (deleteError) {
        return jsonResponse(
          {
            success: false,
            error: `Could not replace old questions: ${deleteError.message}`,
          },
          500,
        );
      }
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until, billing_required, model_unavailable");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((row: any) => {
      const cooldownActive = row.cooldown_until && new Date(row.cooldown_until).getTime() > now;

      enabledMap.set(
        row.provider,
        Boolean(row.enabled) && !cooldownActive && !Boolean(row.billing_required) && !Boolean(row.model_unavailable),
      );
    });

    const priority = normalizePriority(settings?.default_provider_priority);
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const rows: any[] = [];
    const providers: string[] = [];
    const models: string[] = [];

    for (let i = 1; i <= requestedCount; i++) {
      const generated = await generateOne({
        admin,
        userId: user.id,
        subject,
        topic,
        subtopic,
        questionNumber: i,
        totalQuestions: requestedCount,
        difficultyMix,
        questionType,
        includeVisuals,
        priority,
        allowLovable,
        enabledMap,
      });

      providers.push(generated.provider);
      models.push(generated.model);

      const row = normalizeForDb({
        raw: generated.raw,
        subject,
        topic,
        subtopic,
        questionNumber: i,
        provider: generated.provider,
        model: generated.model,
        userId: user.id,
      });

      rows.push(row);
    }

    const { data: inserted, error: insertError } = await admin.from("zscribe_questions").insert(rows).select();

    if (insertError) {
      return jsonResponse(
        {
          success: false,
          error: `Could not save questions: ${insertError.message}`,
        },
        500,
      );
    }

    const uniqueProviders = [...new Set(providers)].join(", ");
    const uniqueModels = [...new Set(models)].join(", ");

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: uniqueProviders,
        model: uniqueModels,
        subject,
        topic,
        subtopic,
        estimated_tokens: null,
        created_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        if (error) console.error("ai_usage insert error:", error.message);
      });

    return jsonResponse({
      success: true,
      source: uniqueProviders.includes("local-fallback") ? "fallback" : "ai",
      requestedCount,
      count: inserted?.length || rows.length,
      provider: uniqueProviders,
      model: uniqueModels,
      subject,
      topic,
      subtopic,
      questions: inserted || rows,
    });
  } catch (e) {
    console.error("generate-questions error:", e);

    return jsonResponse(
      {
        success: false,
        error: e instanceof Error ? e.message : "Unknown error",
      },
      500,
    );
  }
});
