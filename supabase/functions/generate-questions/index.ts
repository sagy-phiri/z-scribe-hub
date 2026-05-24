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
const MAX_QUESTIONS_PER_GENERATION = 20;

type ProviderOptions = {
  priority?: string[];
  allowLovable?: boolean;
  enabledMap?: Map<string, boolean>;
  userId: string;
  admin: any;
};

type GenerateBody = {
  subject?: string;
  subjectName?: string;
  subjectKey?: string;
  subject_key?: string;
  topic?: string;
  topicName?: string;
  topicId?: string;
  topic_id?: string;
  subtopic?: string;
  subtopicName?: string;
  count?: number;
  difficultyMix?: string;
  difficulty_mix?: string;
  questionType?: string;
  question_type?: string;
  includeVisuals?: boolean;
  include_visuals?: boolean;
  replaceExisting?: boolean;
  mode?: "append" | "replace";
  generateImages?: boolean;
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function dedupe(values: string[]) {
  return [...new Set(values.filter(Boolean))].join(", ");
}

function ensureArray(value: unknown, fallback: any[] = []) {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
  }

  if (typeof value === "string" && value.trim()) return [value.trim()];
  if (value && typeof value === "object") return [value];

  return fallback;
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
    "mixed",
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

  const allowed = [
    "state",
    "define",
    "describe",
    "explain",
    "compare",
    "suggest",
    "calculate",
    "evaluate",
    "label",
    "identify",
  ];

  if (allowed.includes(v)) return v;

  if (questionType === "calculation") return "calculate";
  if (questionType === "essay") return "explain";
  if (questionType === "diagram_labeling") return "label";
  if (questionType === "data_response") return "describe";

  return "state";
}

function answerSpaceFor(questionType: string, commandWord: string) {
  if (questionType === "calculation") return "working_space";
  if (questionType === "diagram_labeling") return "paragraph";
  if (questionType === "essay") return "paragraph";
  if (questionType === "data_response") return "paragraph";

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

function fixAboveReferences(text: string): string {
  if (!text) return "";

  return text
    .replace(/\bdiagram below\b/gi, "diagram above")
    .replace(/\bimage below\b/gi, "image above")
    .replace(/\bfigure below\b/gi, "figure above")
    .replace(/\bvisual below\b/gi, "visual above")
    .replace(/\btable below\b/gi, "table above")
    .replace(/\bdiagram given below\b/gi, "diagram given above")
    .replace(/\bimage given below\b/gi, "image given above")
    .replace(/\bfigure given below\b/gi, "figure given above")
    .replace(/\btable given below\b/gi, "table given above")
    .replace(/\bdiagram shown below\b/gi, "diagram shown above")
    .replace(/\bimage shown below\b/gi, "image shown above")
    .replace(/\bfigure shown below\b/gi, "figure shown above")
    .replace(/\btable shown below\b/gi, "table shown above");
}

const superscriptMap: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
};

const subscriptMap: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
};

function toSuperscript(value: string) {
  return value
    .split("")
    .map((c) => superscriptMap[c] || c)
    .join("");
}

function toSubscript(value: string) {
  return value
    .split("")
    .map((c) => subscriptMap[c] || c)
    .join("");
}

function prettifyMathText(text: string) {
  if (!text) return "";

  return text
    .replace(/\^([0-9+\-]+)/g, (_, power) => toSuperscript(power))
    .replace(/_([0-9+\-]+)/g, (_, sub) => toSubscript(sub))
    .replace(/\bcm3\b/g, "cm³")
    .replace(/\bm3\b/g, "m³")
    .replace(/\bdm3\b/g, "dm³")
    .replace(/\bmm2\b/g, "mm²")
    .replace(/\bcm2\b/g, "cm²")
    .replace(/\bm2\b/g, "m²");
}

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

function normalizeDisplayText(value: unknown): string {
  return prettifyMathText(fixAboveReferences(stripBadText(clean(value))));
}

function extractMarkdownTable(text: string): { table: any | null; cleanedText: string } {
  const lines = String(text || "").split("\n");
  const tableLines = lines.filter((line) => /^\s*\|.*\|\s*$/.test(line));

  if (tableLines.length < 2) {
    return { table: null, cleanedText: text };
  }

  const rows = tableLines
    .filter((line) => {
      const compact = line.replace(/\|/g, "").trim();
      return !/^-{2,}(\s*-{2,})*$/.test(compact);
    })
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim()),
    )
    .filter((row) => row.length > 1);

  if (rows.length < 2) {
    return { table: null, cleanedText: text };
  }

  const cleanedText = lines
    .filter((line) => !/^\s*\|.*\|\s*$/.test(line))
    .join("\n")
    .trim();

  return {
    table: {
      columns: rows[0],
      rows: rows.slice(1),
    },
    cleanedText,
  };
}

function normalizeTable(value: any) {
  if (!value || typeof value !== "object") return null;

  if (Array.isArray(value.columns) && Array.isArray(value.rows)) {
    return {
      columns: value.columns.map((x: unknown) => clean(x)),
      rows: value.rows.map((r: any[]) => (Array.isArray(r) ? r.map((x) => clean(x)) : [clean(r)])),
    };
  }

  if (Array.isArray(value.rows) && value.rows.length > 1) {
    return {
      columns: value.rows[0].map((x: unknown) => clean(x)),
      rows: value.rows.slice(1).map((r: any[]) => (Array.isArray(r) ? r.map((x) => clean(x)) : [clean(r)])),
    };
  }

  return null;
}

function isFilledString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasNonEmptyArray(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}

function questionQualityScore(q: any) {
  let score = 0;

  const parts = Array.isArray(q.question_parts) ? q.question_parts : [];
  const hasParts = parts.length > 0;

  if (isFilledString(q.question_text) || isFilledString(q.question_stem)) score++;
  if (isFilledString(q.syllabus_content)) score++;
  if (isFilledString(q.syllabus_skill)) score++;
  if (isFilledString(q.context)) score++;
  if (isFilledString(q.model_answer) || hasParts) score++;
  if (hasNonEmptyArray(q.marking_points) || hasParts) score++;
  if (hasNonEmptyArray(q.accepted_keywords) || hasParts) score++;
  if (hasNonEmptyArray(q.rejected_phrases)) score++;
  if (hasNonEmptyArray(q.common_mistakes)) score++;
  if (hasNonEmptyArray(q.say_this_not_that)) score++;
  if (hasNonEmptyArray(q.answer_checking_rules) || hasParts) score++;
  if (isFilledString(q.explanation)) score++;

  return score;
}

function isQuestionGoodEnough(q: any) {
  return questionQualityScore(q) >= 10;
}

function extractQuestionNumber(row: any): number {
  const display = Number(row?.display_order);
  if (!Number.isNaN(display) && display > 0) return display;

  const title = String(row?.question_title || "");
  const match = title.match(/question\s+(\d+)/i);

  if (match) return Number(match[1]);

  return 0;
}

async function renumberExistingQuestions(admin: any, subject: string, topic: string, subtopic: string) {
  const { data, error } = await admin
    .from("zscribe_questions")
    .select("id, question_title, display_order, created_at")
    .eq("subject", subject)
    .eq("topic", topic)
    .eq("subtopic", subtopic)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Could not load existing questions for renumbering: ${error.message}`);
  }

  const rows = [...(data || [])].sort((a, b) => {
    const ao = extractQuestionNumber(a);
    const bo = extractQuestionNumber(b);

    if (ao !== bo) return ao - bo;

    return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
  });

  const updates = rows.map((row, index) => {
    const nextNumber = index + 1;

    if (row.display_order === nextNumber && row.question_title === `Question ${nextNumber}`) {
      return Promise.resolve();
    }

    return admin
      .from("zscribe_questions")
      .update({
        display_order: nextNumber,
        question_title: `Question ${nextNumber}`,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .then(({ error }: any) => {
        if (error) {
          throw new Error(`Could not renumber question ${row.id}: ${error.message}`);
        }
      });
  });

  await Promise.all(updates);

  return rows.map((row, index) => ({
    ...row,
    display_order: index + 1,
    question_title: `Question ${index + 1}`,
  }));
}

function getNextQuestionNumber(existingRows: any[]) {
  if (!existingRows || existingRows.length === 0) return 1;

  return existingRows.length + 1;
}

function extractExplicitLabelLetters(text: string) {
  const source = String(text || "");

  const rangeMatch = source.match(
    /\b(?:label|labelled|labeled|parts?|letters?|structures?)\s+(?:from\s+)?([A-H])\s*(?:to|-|–)\s*([A-H])/i,
  );

  if (rangeMatch) {
    const start = rangeMatch[1].toUpperCase().charCodeAt(0);
    const end = rangeMatch[2].toUpperCase().charCodeAt(0);

    const letters: string[] = [];

    for (let code = Math.min(start, end); code <= Math.max(start, end); code++) {
      letters.push(String.fromCharCode(code));
    }

    return letters;
  }

  const listMatch = source.match(
    /\b(?:label|labelled|labeled|parts?|letters?|structures?)\s+((?:[A-H]\s*(?:,|and|&)?\s*){2,})/i,
  );

  if (listMatch) {
    const letters = listMatch[1].match(/\b[A-H]\b/gi) || [];
    return [...new Set(letters.map((x) => x.toUpperCase()))];
  }

  const labelledMatch = source.match(/\blabelled\s+([A-H])\b/gi) || source.match(/\blabeled\s+([A-H])\b/gi) || [];

  if (labelledMatch.length) {
    const letters = labelledMatch.map((m) => m.match(/\b[A-H]\b/i)?.[0]?.toUpperCase() || "").filter(Boolean);

    return [...new Set(letters)];
  }

  return [];
}

function normalizeLabelLetters(value: unknown, fallbackText: string) {
  if (Array.isArray(value)) {
    const cleaned = value.map((x) => clean(x).toUpperCase()).filter((x) => /^[A-H]$/.test(x));

    return [...new Set(cleaned)];
  }

  return extractExplicitLabelLetters(fallbackText);
}

function normalizePart(p: any, index: number, subtopic: string) {
  const id = clean(p?.id) || String.fromCharCode(97 + index);
  const label = clean(p?.label) || `(${id})`;
  const marks = clamp(Number(p?.marks || 1), 1, 12);
  const answerSpaceType = clean(p?.answer_space_type) || "paragraph";

  return {
    id,
    label,
    question_text: normalizeDisplayText(p?.question_text) || `Answer part ${label} about ${subtopic}.`,
    marks,
    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(p?.answer_space_lines || answerLinesFor(marks, answerSpaceType)), 1, 20),
    placeholder: clean(p?.placeholder) || "Type your answer...",
    model_answer:
      clean(p?.model_answer) || `A correct answer should address ${label} using accurate knowledge of ${subtopic}.`,
    marking_points: ensureArray(p?.marking_points, [
      {
        point: `Correct answer for part ${label}.`,
        mark: marks,
        note: "Award marks for accurate relevant points.",
      },
    ]),
    accepted_keywords: ensureArray(p?.accepted_keywords, [subtopic]),
    answer_checking_rules: ensureArray(p?.answer_checking_rules, [
      {
        rule: `Check whether part ${label} is answered accurately.`,
        marks,
        required: true,
      },
    ]),
  };
}

const ONE_QUESTION_SCHEMA = `{
  "question_title": "Question 1",
  "question_text": "legacy fallback text only. If multipart, this should be the first part only.",
  "student_instructions": "Answer the question in the space provided.",

  "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
  "difficulty": "easy|medium|hard|challenge",
  "marks": 2,
  "time_limit_minutes": 2,

  "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
  "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate|identify|label",
  "syllabus_content": "the exact syllabus content being tested",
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
    "visual_type": "none|ai_image",
    "labels": []
  },

  "question_format": "single|stem_parts",
  "question_stem": "",
  "stem_table": null,
  "question_parts": []
}`;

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

Critical rules:
- Return valid JSON only.
- Do NOT copy ECoL past paper wording.
- Do NOT invent official paper references.
- Do NOT say the question is official.
- Do NOT leave important fields empty.
- Do NOT include hints.
- Do NOT include markdown image syntax.
- Do NOT include base64 image data.
- Do NOT include SVG code.
- Do NOT put [Visual: ...], [Diagram: ...] or [Image: ...] inside question text.
- If a diagram, image, figure, visual or table is used, refer to it as "above", not "below".
- Visuals appear above the question in the app.
- The visual must be an AI image, not SVG.
- Your output will be saved directly into a database for automatic marking.

Use examiner logic:
syllabus content + command word + context + marks + mark scheme = exam-style question.`;

  const requestedType = args.questionType.toLowerCase();

  const shouldPreferParts = ["structured", "data_response", "practical", "diagram_labeling", "mixed"].includes(
    requestedType,
  );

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
- Use short, clear exam wording.
- Avoid giant stems.
- If background/context is long, put it in question_stem, not question_text.
- If a question has (a), (b), (c), use question_format = "stem_parts".
- For stem_parts, the app will show stem first, then each part separately.
- For stem_parts, question_parts must contain the actual part questions.
- Do not put all parts into one huge question_text field.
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
- Do not include raw markdown tables in question_text. If a table is needed, use stem_table.
- If a calculation question uses powers, write x³ not x^3.
- If this is a calculation question, use a real formula and set formula_required true.
- If no formula is needed, formula_required false and formula_reference "".

AI image visual rules:
- If a visual is needed, set diagram_required true.
- Set visual.needed true.
- Set visual.visual_type to "ai_image".
- Fill visual.visual_prompt with a detailed prompt for the diagram image model.
- Do NOT generate SVG.
- Do NOT generate template code.
- Do NOT include visual.svg_code.
- If the question asks to label A, B, C or A-D, the visual prompt must say to label the diagram with ONLY those letters.
- If the diagram uses A, B, C labels, do not reveal their real names in the question text. Put answers in model_answer and marking_points only.
- If no visual is needed, visual.needed false and visual.visual_type "none".

Multipart rule:
${
  shouldPreferParts
    ? `Prefer question_format = "stem_parts" with a short question_stem and 2–4 question_parts like (a), (b), (c). Each part must have its own marks, model_answer, marking_points, accepted_keywords and answer_checking_rules.`
    : `Use question_format = "single" unless the question naturally needs parts.`
}`;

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
Do not copy official exam wording.
Do not include hints.
Do not include SVG.
Do not include base64.
Do not include markdown image syntax.
If a diagram/table/figure is mentioned, say it is above, not below.`;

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
- Fill every important empty field.
- marking_points must not be empty.
- accepted_keywords must not be empty.
- rejected_phrases must not be empty.
- common_mistakes must not be empty.
- say_this_not_that must not be empty.
- answer_checking_rules must not be empty.
- syllabus_content, syllabus_skill, context, model_answer and explanation must not be empty.
- If the question has parts, use question_format = "stem_parts".
- Do not put all parts into one huge question_text field.
- If a visual is needed, visual.visual_type must be "ai_image".
- Do not include SVG.
- If labels A, B, C are needed, visual.labels must be ["A","B","C"].
- If a diagram/table/figure is mentioned, say it is above, not below.
- Marks must match the marking points.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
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

  let provider = first.provider;
  let model = first.model;

  let parsed = safeJSON(first.text);

  if (!parsed) {
    throw new Error(`AI returned invalid JSON for Question ${args.questionNumber}`);
  }

  if (Array.isArray(parsed)) {
    parsed = parsed[0];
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
      parsed = Array.isArray(repaired) ? repaired[0] : repaired;
    }
  }

  if (!isQuestionGoodEnough(parsed)) {
    throw new Error(`AI returned an incomplete question for Question ${args.questionNumber}. Nothing was saved.`);
  }

  return { question: parsed, provider, model };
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

  const questionTypeRaw = normalizeQuestionType(clean(q.question_type));
  const questionType = questionTypeRaw === "mixed" ? "structured" : questionTypeRaw;
  const commandWord = normalizeCommandWord(clean(q.command_word), questionType);
  const marks = clamp(Number(q.marks || 2), 1, 12);
  const answerSpaceType = clean(q.answer_space_type) || answerSpaceFor(questionType, commandWord);

  let rawStem = normalizeDisplayText(q.question_stem);
  let rawQuestionText = normalizeDisplayText(q.question_text);

  const stemTableFromStem = extractMarkdownTable(rawStem);
  rawStem = stemTableFromStem.cleanedText;

  const stemTableFromQuestion = extractMarkdownTable(rawQuestionText);
  rawQuestionText = stemTableFromQuestion.cleanedText;

  const normalizedStemTable =
    normalizeTable(q.stem_table) || stemTableFromStem.table || stemTableFromQuestion.table || null;

  const rawParts = Array.isArray(q.question_parts) ? q.question_parts : [];
  const parts = rawParts.map((p: any, i: number) => normalizePart(p, i, args.subtopic));

  const questionFormat = parts.length > 0 || clean(q.question_format) === "stem_parts" ? "stem_parts" : "single";

  if (questionFormat === "stem_parts" && !rawStem) {
    rawStem =
      normalizeDisplayText(q.context) || `Use the information provided to answer the parts about ${args.subtopic}.`;
  }

  if (questionFormat === "stem_parts" && parts.length > 0) {
    rawQuestionText = parts[0].question_text;
  }

  const visualPrompt = clean(visual.visual_prompt || q.visual_prompt);
  const allQuestionTextForLabels = `${rawStem}\n${rawQuestionText}\n${parts
    .map((p) => p.question_text)
    .join("\n")}\n${visualPrompt}`;

  const labelLetters = normalizeLabelLetters(visual.labels || q.visual_labels, allQuestionTextForLabels);

  const visualNeeded = Boolean(q.diagram_required || visual.needed || visualPrompt);

  const finalMarkingPoints = ensureArray(
    q.marking_points,
    parts.flatMap((p) => p.marking_points || []),
  );

  return {
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,

    question_title: `Question ${args.questionNumber}`,
    display_order: args.questionNumber,

    question_text: rawQuestionText || `Answer this question about ${args.subtopic}.`,
    student_instructions: clean(q.student_instructions) || "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: normalizeDifficulty(clean(q.difficulty)),
    marks,
    time_limit_minutes: clamp(Number(q.time_limit_minutes || marks), 1, 30),

    assessment_objective: clean(q.assessment_objective) || "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: clean(q.syllabus_content) || `${args.subtopic} under ${args.topic} in ${args.subject}.`,
    syllabus_skill: clean(q.syllabus_skill) || `Use correct knowledge and exam wording for ${args.subtopic}.`,
    context: normalizeDisplayText(q.context) || `This question is based on ${args.subtopic}.`,

    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(q.answer_space_lines || answerLinesFor(marks, answerSpaceType)), 1, 20),
    answer_space_placeholder: clean(q.answer_space_placeholder) || "Type your answer...",

    model_answer:
      clean(q.model_answer) ||
      (parts.length > 0
        ? parts.map((p) => `${p.label} ${p.model_answer}`).join("\n")
        : `A correct answer should answer "${commandWord}" using correct information about ${args.subtopic}.`),

    marking_points: finalMarkingPoints.length
      ? finalMarkingPoints
      : [
          {
            point: `Correct relevant answer about ${args.subtopic}.`,
            mark: 1,
            note: "Award for accurate content.",
          },
        ],
    accepted_keywords: ensureArray(q.accepted_keywords, [args.subtopic, args.topic]),
    rejected_phrases: ensureArray(q.rejected_phrases, [
      "vague answer",
      "irrelevant answer",
      "incorrect scientific wording",
    ]),
    common_mistakes: ensureArray(q.common_mistakes, [
      "Not answering the command word.",
      "Writing too vaguely.",
      "Leaving out key syllabus terms.",
    ]),
    say_this_not_that: ensureArray(q.say_this_not_that, [
      {
        dont_write: "It helps.",
        write_this: `Explain specifically how ${args.subtopic} works or why it matters.`,
        why_it_scores: "Specific scientific wording is easier to match to marking points.",
      },
    ]),
    answer_checking_rules: ensureArray(q.answer_checking_rules, [
      {
        rule: `Check for correct relevant knowledge about ${args.subtopic}.`,
        marks,
        required: true,
      },
    ]),

    exam_skill_tested: clean(q.exam_skill_tested) || `${commandWord} knowledge of ${args.subtopic}`,
    explanation:
      clean(q.explanation) ||
      `This question tests ${args.subtopic}. A strong answer uses the correct command word, key terms, and enough detail for the marks.`,

    formula_required: Boolean(q.formula_required || questionType === "calculation"),
    formula_reference:
      prettifyMathText(clean(q.formula_reference)) ||
      (questionType === "calculation" ? "Use the relevant formula for this subtopic." : ""),

    diagram_required: visualNeeded,

    // AI-image-only visual storage.
    visual_prompt: visualPrompt,
    visual_type: visualNeeded ? "ai_image" : "none",
    visual_svg: "",
    visual_image_url: clean(q.visual_image_url),
    visual_labels: labelLetters,

    question_format: questionFormat,
    question_stem: rawStem,
    question_parts: parts,
    stem_table: normalizedStemTable,

    status: "needs_review",
    generated_by_provider: args.provider,
    generated_by_model: args.model,
    created_by: args.userId,
    updated_at: new Date().toISOString(),
  };
}

function buildDefaultVisualPrompt(row: any) {
  const labels =
    Array.isArray(row.visual_labels) && row.visual_labels.length
      ? `The diagram must use ONLY these label letters: ${row.visual_labels.join(", ")}.`
      : "Use short labels only if needed.";

  return `
Create a clean LGCSE Biology exam-style diagram.

Subject: ${row.subject}
Topic: ${row.topic}
Subtopic: ${row.subtopic}

Question stem:
${row.question_stem || "None"}

Question:
${row.question_text}

${labels}

The image must be clean, readable on a phone, white background, black exam-paper line art, and scientifically accurate.
No SVG.
No template.
No cartoon.
No random rectangles.
No watermark.
No long paragraph text inside the image.
`;
}

function isBadImageUrl(url: string) {
  const u = clean(url).toLowerCase();

  return !u || u.endsWith(".svg") || u.includes("image/svg") || u.includes("base64") || u.includes("placeholder");
}

async function generateDiagramImage(args: {
  supabaseUrl: string;
  serviceRoleKey: string;
  authHeader: string;
  row: any;
}) {
  const prompt = clean(args.row.visual_prompt) || buildDefaultVisualPrompt(args.row);

  const questionText = [
    args.row.question_stem,
    args.row.question_text,
    ...(Array.isArray(args.row.question_parts) ? args.row.question_parts.map((p: any) => p.question_text) : []),
  ]
    .filter(Boolean)
    .join("\n");

  const response = await fetch(`${args.supabaseUrl}/functions/v1/generate-diagram`, {
    method: "POST",
    headers: {
      Authorization: args.authHeader,
      apikey: args.serviceRoleKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      subject: args.row.subject,
      topic: args.row.topic,
      subtopic: args.row.subtopic,
      questionText,
      labelLetters: args.row.visual_labels || [],
      forceRegenerate: true,
      saveToVisuals: false,
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data?.error) {
    throw new Error(data?.error || `generate-diagram failed with status ${response.status}`);
  }

  if (isBadImageUrl(data.imageUrl)) {
    throw new Error("generate-diagram did not return a valid AI image URL.");
  }

  return {
    imageUrl: data.imageUrl,
    labels: data.labels || args.row.visual_labels || [],
    provider: data.provider || "generate-diagram",
  };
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

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", user.id);

  const roles = new Set((roleRows || []).map((r: any) => r.role));

  return {
    allowed:
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      roles.has("admin") ||
      roles.has("super_admin") ||
      roles.has("content_editor") ||
      roles.has("question_editor"),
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
      return json(401, { success: false, error: "Unauthorized" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        success: false,
        error: "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const user = await getCurrentUser(admin, authHeader);

    if (!user) {
      return json(401, { success: false, error: "Unauthorized" });
    }

    const permission = await isQuestionEditor(admin, user);

    if (!permission.allowed) {
      return json(403, {
        success: false,
        error: "Question Studio editor access required",
        email: permission.email,
        profile_role: permission.profileRole,
      });
    }

    const body = (await req.json().catch(() => ({}))) as GenerateBody;

    const subject = clean(body.subject || body.subjectName || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicName || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic || body.subtopicName);

    const requestedCount = clamp(Number(body.count ?? 5), 1, MAX_QUESTIONS_PER_GENERATION);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    // generateImages means: if AI says a visual is needed, call generate-diagram immediately.
    const generateImages = Boolean(body.generateImages ?? true);

    const replaceExisting = body.replaceExisting === true || body.mode === "replace";

    if (!subject || !topic || !subtopic) {
      return json(400, {
        success: false,
        error: "subject, topic and subtopic are required",
      });
    }

    let existingRows: any[] = [];

    if (replaceExisting) {
      const { error: deleteError } = await admin
        .from("zscribe_questions")
        .delete()
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic);

      if (deleteError) {
        return json(500, {
          success: false,
          error: `Could not clear old questions before regeneration: ${deleteError.message}`,
        });
      }

      existingRows = [];
    } else {
      existingRows = await renumberExistingQuestions(admin, subject, topic, subtopic);
    }

    const startNumber = getNextQuestionNumber(existingRows);
    const finalTotalAfterInsert = existingRows.length + requestedCount;

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(400, {
        success: false,
        error: "AI is disabled in admin settings. No fallback questions were generated.",
      });
    }

    const priority: string[] | undefined = Array.isArray(settings?.default_provider_priority)
      ? settings.default_provider_priority
      : undefined;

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

    for (let i = 0; i < requestedCount; i++) {
      const actualQuestionNumber = startNumber + i;

      const result = await generateOneQuestion({
        subject,
        topic,
        subtopic,
        questionNumber: actualQuestionNumber,
        totalQuestions: finalTotalAfterInsert,
        difficultyMix,
        questionType,
        includeVisuals,
        providerOpts,
      });

      providerList.push(result.provider);
      modelList.push(result.model);

      let row = normalizeForDatabase({
        raw: result.question,
        subject,
        topic,
        subtopic,
        questionNumber: actualQuestionNumber,
        provider: result.provider,
        model: result.model,
        userId: user.id,
      });

      if (includeVisuals && generateImages && row.diagram_required) {
        const image = await generateDiagramImage({
          supabaseUrl,
          serviceRoleKey,
          authHeader,
          row,
        });

        row = {
          ...row,
          visual_type: "ai_image",
          visual_svg: "",
          visual_image_url: image.imageUrl,
          visual_labels: image.labels || row.visual_labels || [],
          diagram_required: true,
          generated_by_provider: `${row.generated_by_provider}, diagram:${image.provider}`,
        };

        providerList.push(`diagram:${image.provider}`);
      }

      rows.push(row);
    }

    const { data: inserted, error: insertErr } = await admin.from("zscribe_questions").insert(rows).select("*");

    if (insertErr) {
      return json(500, {
        success: false,
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    const sortedInserted = (inserted || rows).sort(
      (a: any, b: any) => Number(a.display_order || 0) - Number(b.display_order || 0),
    );

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: dedupe(providerList),
        model: dedupe(modelList),
        subject,
        topic,
        subtopic,
        estimated_tokens: null,
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    const { count: totalCountAfterSave } = await admin
      .from("zscribe_questions")
      .select("id", { count: "exact", head: true })
      .eq("subject", subject)
      .eq("topic", topic)
      .eq("subtopic", subtopic);

    return json(200, {
      success: true,
      source: "ai",
      requestedCount,
      count: sortedInserted.length,
      totalCount: totalCountAfterSave ?? finalTotalAfterInsert,
      startNumber,
      endNumber: startNumber + sortedInserted.length - 1,
      provider: dedupe(providerList),
      model: dedupe(modelList),
      subject,
      topic,
      subtopic,
      replacedExisting: replaceExisting,
      aiOnly: true,
      imageOnlyVisuals: true,
      questions: sortedInserted,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      success: false,
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});
