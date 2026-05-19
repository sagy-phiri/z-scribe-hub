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
const CHUNK_SIZE = 5;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

type GeneratedQuestion = Record<string, any>;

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

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {
      // continue
    }
  }

  const a = text.indexOf("[");
  const b = text.lastIndexOf("]");
  if (a >= 0 && b > a) {
    try {
      return { questions: JSON.parse(text.slice(a, b + 1)) };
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

function getAnswerSpaceType(questionType: string, commandWord: string) {
  const qt = questionType.toLowerCase();
  const cw = commandWord.toLowerCase();

  if (qt.includes("calculation") || cw === "calculate") return "working_space";
  if (qt.includes("diagram")) return "diagram";
  if (qt.includes("essay")) return "paragraph";
  if (cw === "explain" || cw === "describe" || cw === "evaluate") {
    return "paragraph";
  }
  return "paragraph";
}

function getAnswerSpaceLines(marks: number, answerType: string) {
  if (answerType === "short_text") return 2;
  if (answerType === "working_space") return Math.max(5, marks + 3);
  if (answerType === "diagram") return Math.max(6, marks + 3);
  return Math.max(4, marks + 2);
}

function defaultMarkingPoints(q: GeneratedQuestion, marks: number) {
  const answer = clean(q.model_answer);
  const command = clean(q.command_word) || "state";

  if (Array.isArray(q.marking_points) && q.marking_points.length > 0) {
    return q.marking_points;
  }

  const points = [];

  for (let i = 1; i <= marks; i++) {
    points.push({
      point:
        i === 1
          ? `Award 1 mark for a correct ${command} response linked to ${clean(q.syllabus_skill) || "the subtopic"}.`
          : `Award 1 mark for a further correct detail, keyword, example, calculation step, or explanation.`,
      mark: 1,
      note: answer
        ? `The student's answer should match the model answer idea: ${answer.slice(0, 180)}`
        : "The student's answer must be scientifically/mathematically correct and relevant to the question.",
    });
  }

  return points;
}

function defaultCheckingRules(q: GeneratedQuestion, marks: number) {
  if (Array.isArray(q.answer_checking_rules) && q.answer_checking_rules.length > 0) {
    return q.answer_checking_rules;
  }

  const rules = [];

  for (let i = 1; i <= marks; i++) {
    rules.push({
      rule:
        i === 1
          ? `Check that the student answers the command word "${clean(q.command_word) || "state"}" correctly.`
          : `Check for an additional valid marking point, keyword, step, unit, or explanation.`,
      marks: 1,
      required: i === 1,
    });
  }

  return rules;
}

function defaultAcceptedKeywords(q: GeneratedQuestion) {
  const existing = ensureArray(q.accepted_keywords);
  if (existing.length > 0) return existing;

  const words = [clean(q.subtopic), clean(q.command_word), clean(q.syllabus_skill)].filter(Boolean);

  return words.length > 0 ? words : ["correct idea", "relevant keyword"];
}

function defaultRejectedPhrases(q: GeneratedQuestion) {
  const existing = ensureArray(q.rejected_phrases);
  if (existing.length > 0) return existing;

  return ["vague answer with no key term", "answer not linked to the question", "incorrect scientific wording"];
}

function defaultCommonMistakes(q: GeneratedQuestion) {
  const existing = ensureArray(q.common_mistakes);
  if (existing.length > 0) return existing;

  return [
    `Not answering the command word "${clean(q.command_word) || "state"}".`,
    "Writing a memorised sentence that does not fit the question.",
    "Leaving out important keywords or units where needed.",
  ];
}

function defaultSayThisNotThat(q: GeneratedQuestion) {
  const existing = ensureArray(q.say_this_not_that);
  if (existing.length > 0) return existing;

  return [
    {
      dont_write: "It just happens.",
      write_this: clean(q.model_answer) || `Use correct keywords linked to ${clean(q.subtopic) || "the subtopic"}.`,
      why_it_scores: "The improved answer is specific and matches the marking points.",
    },
  ];
}

function normalizeDifficulty(value: string) {
  const v = value.toLowerCase();
  if (["easy", "medium", "hard", "challenge"].includes(v)) return v;
  return "medium";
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

function normalizeCommandWord(value: string, questionType: string) {
  const v = value.toLowerCase();

  const allowed = ["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"];

  if (allowed.includes(v)) return v;

  if (questionType === "calculation") return "calculate";
  if (questionType === "essay") return "explain";
  return "state";
}

function buildFallbackQuestion(args: { number: number; subject: string; topic: string; subtopic: string }) {
  return {
    question_title: `Question ${args.number}`,
    question_text: `State one important fact about ${args.subtopic}.`,
    student_instructions: "Answer the question in the space provided.",
    question_type: "short_answer",
    difficulty: "easy",
    marks: 1,
    time_limit_minutes: 1,
    assessment_objective: "AO1 knowledge",
    command_word: "state",
    syllabus_content: `${args.subtopic} in ${args.topic}.`,
    syllabus_skill: `Recall a correct fact about ${args.subtopic}.`,
    context: `This question tests basic knowledge of ${args.subtopic}.`,
    answer_space_type: "paragraph",
    answer_space_lines: 3,
    answer_space_placeholder: "Type your answer...",
    model_answer: `A correct answer should state a relevant fact about ${args.subtopic}.`,
    marking_points: [
      {
        point: `States one correct fact about ${args.subtopic}.`,
        mark: 1,
        note: "The fact must be relevant and accurate.",
      },
    ],
    accepted_keywords: [args.subtopic],
    rejected_phrases: ["irrelevant answer", "vague answer"],
    common_mistakes: ["Writing an answer that is not linked to the subtopic."],
    say_this_not_that: [
      {
        dont_write: "It is important.",
        write_this: `State a specific fact about ${args.subtopic}.`,
        why_it_scores: "It is specific and can be matched to the mark scheme.",
      },
    ],
    answer_checking_rules: [
      {
        rule: `Check that the answer gives one correct fact about ${args.subtopic}.`,
        marks: 1,
        required: true,
      },
    ],
    exam_skill_tested: "Recall",
    explanation: `This question checks whether the student knows a basic fact about ${args.subtopic}.`,
    formula_required: false,
    formula_reference: "",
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

function normalizeQuestion(args: {
  raw: GeneratedQuestion;
  number: number;
  subject: string;
  topic: string;
  subtopic: string;
}) {
  const q = {
    ...args.raw,
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,
  };

  const questionType = normalizeQuestionType(clean(q.question_type));
  const commandWord = normalizeCommandWord(clean(q.command_word), questionType);
  const marks = clamp(Number(q.marks || 2), 1, 12);
  const answerSpaceType = clean(q.answer_space_type) || getAnswerSpaceType(questionType, commandWord);

  const visual = q.visual || {};
  const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

  const questionText = clean(q.question_text) || `Answer this question about ${args.subtopic}.`;

  const modelAnswer =
    clean(q.model_answer) ||
    `A correct answer should directly answer the command word "${commandWord}" using accurate information about ${args.subtopic}.`;

  const normalized = {
    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,

    question_title: `Question ${args.number}`,
    question_text: questionText,
    student_instructions: clean(q.student_instructions) || "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: normalizeDifficulty(clean(q.difficulty)),
    marks,
    time_limit_minutes: clamp(Number(q.time_limit_minutes || marks), 1, 30),

    assessment_objective: clean(q.assessment_objective) || "AO1 knowledge",
    command_word: commandWord,
    syllabus_content: clean(q.syllabus_content) || `${args.subtopic} as part of ${args.topic} in ${args.subject}.`,
    syllabus_skill: clean(q.syllabus_skill) || `Use correct knowledge and keywords for ${args.subtopic}.`,
    context: clean(q.context) || `This question is based on the LGCSE subtopic ${args.subtopic}.`,

    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(q.answer_space_lines || getAnswerSpaceLines(marks, answerSpaceType)), 1, 20),
    answer_space_placeholder: clean(q.answer_space_placeholder) || "Type your answer...",

    model_answer: modelAnswer,
    marking_points: defaultMarkingPoints({ ...q, model_answer: modelAnswer }, marks),
    accepted_keywords: defaultAcceptedKeywords(q),
    rejected_phrases: defaultRejectedPhrases(q),
    common_mistakes: defaultCommonMistakes({
      ...q,
      command_word: commandWord,
    }),
    say_this_not_that: defaultSayThisNotThat({
      ...q,
      model_answer: modelAnswer,
      subtopic: args.subtopic,
    }),
    answer_checking_rules: defaultCheckingRules(
      {
        ...q,
        command_word: commandWord,
      },
      marks,
    ),

    exam_skill_tested: clean(q.exam_skill_tested) || `${commandWord} knowledge of ${args.subtopic}`,
    explanation:
      clean(q.explanation) ||
      `This question tests ${args.subtopic}. A strong answer uses the correct command word, key terms, and enough detail for the marks available.`,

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
  };

  return normalized;
}

const QUESTION_SCHEMA = `{
  "questions": [
    {
      "question_title": "Question 1",
      "question_text": "full original exam-style question",
      "student_instructions": "short instruction shown above the answer box",

      "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
      "difficulty": "easy|medium|hard|challenge",
      "marks": 2,
      "time_limit_minutes": 2,

      "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
      "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate",
      "syllabus_content": "the syllabus idea being tested, in original wording",
      "syllabus_skill": "the skill students must show",
      "context": "the situation or scenario used in the question",

      "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
      "answer_space_lines": 4,
      "answer_space_placeholder": "Type your answer...",

      "model_answer": "clear model answer",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why this scores" }
      ],
      "accepted_keywords": ["keywords or phrases that should earn marks"],
      "rejected_phrases": ["wrong or weak phrases"],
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
          "rule": "what the answer checker should check",
          "marks": 1,
          "required": true
        }
      ],

      "exam_skill_tested": "what exam skill this question tests",
      "explanation": "feedback explanation shown after marking",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "",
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
  startNumber: number;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.

Never copy ECoL past-paper wording.
Never invent fake paper references.
Never say the questions are official ECoL questions.

Use examiner logic:
syllabus content + command word + context + marks + marking scheme = exam-style question.

Every question must support automatic answer checking using:
model_answer, marking_points, accepted_keywords, rejected_phrases, common_mistakes, answer_checking_rules, and explanation.

Reply with VALID JSON ONLY.
No markdown.
No text outside JSON.`;

  const user = `Create EXACTLY ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals where useful: ${args.includeVisuals ? "yes" : "no"}
Question numbering starts at: Question ${args.startNumber}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

STRICT RULES:
- You must return EXACTLY ${args.count} questions.
- Do not return fewer.
- Do not return more.
- Fill EVERY field.
- Do not leave model_answer empty.
- Do not leave marking_points empty.
- Do not leave accepted_keywords empty.
- Do not leave rejected_phrases empty.
- Do not leave common_mistakes empty.
- Do not leave answer_checking_rules empty.
- Do not leave syllabus_content empty.
- Do not leave syllabus_skill empty.
- Do not leave context empty.
- Do not leave explanation empty.
- question_title must be "Question ${args.startNumber}", then "Question ${args.startNumber + 1}", and so on.
- Do not include hints.
- Every question must include an answer space.
- Every question must have a command word.
- Every question must have an assessment objective.
- Marks must match the marking points.
- For calculations, set formula_required=true and include formula_reference.
- If no visual is needed, set visual.needed=false and visual.svg_code="".`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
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
          questions: existing,
          count: existing.length,
          requestedCount,
          message: "Questions already exist for this subtopic. Use force=true to generate more.",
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

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const generatedRaw: GeneratedQuestion[] = [];
    const providerUsed: string[] = [];
    const modelUsed: string[] = [];

    let currentNumber = 1;

    while (generatedRaw.length < requestedCount) {
      const remaining = requestedCount - generatedRaw.length;
      const chunkCount = Math.min(CHUNK_SIZE, remaining);

      let chosen;

      try {
        chosen = await callWithFallback(
          buildMessages({
            subject,
            topic,
            subtopic,
            count: chunkCount,
            difficultyMix,
            questionType,
            includeVisuals,
            startNumber: currentNumber,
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
        console.error("AI chunk failed:", e);

        while (generatedRaw.length < requestedCount) {
          generatedRaw.push(
            buildFallbackQuestion({
              number: generatedRaw.length + 1,
              subject,
              topic,
              subtopic,
            }),
          );
        }

        break;
      }

      providerUsed.push(chosen.provider);
      modelUsed.push(chosen.model);

      const parsed = safeJSON(chosen.text);
      const chunkQuestions = Array.isArray(parsed?.questions) ? parsed.questions : [];

      const usable = chunkQuestions.filter((q: any) => q && typeof q === "object").slice(0, chunkCount);

      if (usable.length === 0) {
        for (let i = 0; i < chunkCount; i++) {
          generatedRaw.push(
            buildFallbackQuestion({
              number: generatedRaw.length + 1,
              subject,
              topic,
              subtopic,
            }),
          );
        }
      } else {
        generatedRaw.push(...usable);
      }

      currentNumber = generatedRaw.length + 1;
    }

    const exactRaw = generatedRaw.slice(0, requestedCount);

    while (exactRaw.length < requestedCount) {
      exactRaw.push(
        buildFallbackQuestion({
          number: exactRaw.length + 1,
          subject,
          topic,
          subtopic,
        }),
      );
    }

    const rows = exactRaw.map((raw, index) => {
      const normalized = normalizeQuestion({
        raw,
        number: index + 1,
        subject,
        topic,
        subtopic,
      });

      return {
        ...normalized,
        status: "needs_review",
        generated_by_provider: providerUsed.join(", ") || "fallback",
        generated_by_model: modelUsed.join(", ") || "fallback",
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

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
        provider: providerUsed.join(", ") || "fallback",
        model: modelUsed.join(", ") || "fallback",
        subject,
        topic,
        subtopic,
        estimated_tokens: null,
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: providerUsed.length ? "ai" : "fallback",
      provider: providerUsed.join(", ") || "fallback",
      model: modelUsed.join(", ") || "fallback",
      requestedCount,
      count: inserted?.length || rows.length,
      questions: inserted || rows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});
