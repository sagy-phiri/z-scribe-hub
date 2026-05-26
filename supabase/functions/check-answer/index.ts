/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

type MarkingResult = {
  pointsAwarded: number;
  maxMarks: number;
  correct: boolean;
  percentage: number;
  grade: "excellent" | "good" | "partial" | "weak" | "incorrect";
  feedback: string;
  improvementTips: string;
  marksBreakdown: {
    point: string;
    awarded: boolean;
    mark: number;
    reason: string;
  }[];
  missingPoints: string[];
  matchedKeywords: string[];
  provider: string;
  model: string;
  fallback?: boolean;
};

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
    return value.map((item) => clean(item).toLowerCase()).filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.map((item) => clean(item).toLowerCase()).filter(Boolean);
      }
    } catch {
      return value
        .split(",")
        .map((item) => clean(item).toLowerCase())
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

function clampMarks(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function normalizeResult(raw: any, maxMarks: number, provider: string, model: string): MarkingResult {
  const pointsAwarded = clampMarks(Number(raw?.pointsAwarded ?? 0), 0, maxMarks);
  const percentage = maxMarks > 0 ? Math.round((pointsAwarded / maxMarks) * 100) : 0;

  let grade: MarkingResult["grade"] = "incorrect";

  if (percentage >= 85) grade = "excellent";
  else if (percentage >= 65) grade = "good";
  else if (percentage >= 40) grade = "partial";
  else if (percentage > 0) grade = "weak";

  const marksBreakdownRaw = ensureArray(raw?.marksBreakdown);

  const marksBreakdown = marksBreakdownRaw.map((item: any) => ({
    point: clean(item?.point) || "Marking point",
    awarded: Boolean(item?.awarded),
    mark: Number(item?.mark || 1),
    reason: clean(item?.reason) || "Checked against the mark scheme.",
  }));

  return {
    pointsAwarded,
    maxMarks,
    correct: pointsAwarded >= maxMarks && maxMarks > 0,
    percentage,
    grade,
    feedback: clean(raw?.feedback) || "Your answer was checked against the stored marking scheme.",
    improvementTips:
      clean(raw?.improvementTips) || "Improve by adding more specific keywords and matching the marking points.",
    marksBreakdown,
    missingPoints: ensureArray(raw?.missingPoints).map(clean).filter(Boolean),
    matchedKeywords: ensureArray(raw?.matchedKeywords).map(clean).filter(Boolean),
    provider,
    model,
    fallback: Boolean(raw?.fallback || false),
  };
}

function keywordsFromQuestion(q: any): string[] {
  const accepted = ensureArray(q.accepted_keywords);
  const markingPoints = ensureArray(q.marking_points);
  const answerRules = ensureArray(q.answer_checking_rules);

  const rawWords = [
    ...accepted.map((item) => clean(item)),
    ...markingPoints.map((item: any) => clean(item?.point || item)),
    ...answerRules.map((item: any) => clean(item?.rule || item)),
    clean(q.model_answer),
  ].join(" ");

  const stopWords = new Set([
    "this",
    "that",
    "with",
    "from",
    "they",
    "them",
    "then",
    "than",
    "must",
    "should",
    "would",
    "could",
    "answer",
    "student",
    "question",
    "mark",
    "marks",
    "point",
    "correct",
    "explain",
    "describe",
    "state",
    "calculate",
    "because",
    "therefore",
    "which",
    "where",
    "when",
    "what",
    "about",
  ]);

  return rawWords
    .toLowerCase()
    .split(/[^a-z0-9₂₃²³]+/i)
    .map((w) => w.trim())
    .filter((w) => w.length > 3 && !stopWords.has(w))
    .slice(0, 80);
}

function offlineMark(args: { q: any; studentAnswer: string; maxMarks: number }): MarkingResult {
  const { q, studentAnswer, maxMarks } = args;

  const ans = studentAnswer.toLowerCase();
  const markingPoints = ensureArray(q.marking_points);
  const rules = ensureArray(q.answer_checking_rules);
  const keywords = keywordsFromQuestion(q);

  const matchedKeywords = [...new Set(keywords.filter((k) => ans.includes(k.toLowerCase())))];

  const keywordScore = keywords.length
    ? matchedKeywords.length / Math.min(keywords.length, Math.max(4, maxMarks * 3))
    : 0;

  let estimatedMarks = Math.round(keywordScore * maxMarks);

  if (studentAnswer.trim().length < 5) estimatedMarks = 0;

  estimatedMarks = clampMarks(estimatedMarks, 0, maxMarks);

  const pointsToUse = markingPoints.length > 0 ? markingPoints : rules;

  const marksBreakdown = pointsToUse.slice(0, Math.max(maxMarks, 1)).map((item: any, index: number) => {
    const point = clean(item?.point || item?.rule || item);
    const awarded = index < estimatedMarks;

    return {
      point: point || `Marking point ${index + 1}`,
      awarded,
      mark: Number(item?.mark || item?.marks || 1),
      reason: awarded
        ? "Likely matched by keywords or relevant wording in the answer."
        : "Not clearly found in the answer during offline checking.",
    };
  });

  const missingPoints = marksBreakdown.filter((item) => !item.awarded).map((item) => item.point);

  const percentage = maxMarks > 0 ? Math.round((estimatedMarks / maxMarks) * 100) : 0;

  let grade: MarkingResult["grade"] = "incorrect";

  if (percentage >= 85) grade = "excellent";
  else if (percentage >= 65) grade = "good";
  else if (percentage >= 40) grade = "partial";
  else if (percentage > 0) grade = "weak";

  return {
    pointsAwarded: estimatedMarks,
    maxMarks,
    correct: estimatedMarks >= maxMarks && maxMarks > 0,
    percentage,
    grade,
    feedback:
      "Marked using offline keyword matching because AI graders are temporarily unavailable. This is an estimate, not a final examiner judgement.",
    improvementTips:
      "Compare your answer with the marking points. Add missing keywords, explain the command word properly, and include enough detail for the marks.",
    marksBreakdown,
    missingPoints,
    matchedKeywords,
    provider: "local-fallback",
    model: "keyword-matcher",
    fallback: true,
  };
}

function buildSystemPrompt() {
  return `You are Z-Scribe AI Marker.

You mark LGCSE-style student answers fairly and strictly.

Rules:
- Use the stored marking scheme.
- Award marks based on meaning, not exact wording only.
- Accept equivalent correct wording.
- Do not award vague answers.
- Do not exceed the maximum marks.
- Be helpful and encouraging.
- Explain how the student can improve.
- Return VALID JSON ONLY. No markdown. No extra text.

JSON shape:
{
  "pointsAwarded": number,
  "correct": boolean,
  "feedback": "string",
  "improvementTips": "string",
  "marksBreakdown": [
    {
      "point": "marking point",
      "awarded": true,
      "mark": 1,
      "reason": "why awarded or not awarded"
    }
  ],
  "missingPoints": ["string"],
  "matchedKeywords": ["string"]
}`;
}

function buildUserPrompt(args: { q: any; studentAnswer: string; maxMarks: number }) {
  const { q, studentAnswer, maxMarks } = args;

  return `Mark this student's answer.

Question:
${clean(q.question_text)}

Subject/topic/subtopic:
${clean(q.subject)} > ${clean(q.topic)} > ${clean(q.subtopic)}

Command word:
${clean(q.command_word)}

Assessment objective:
${clean(q.assessment_objective)}

Syllabus content:
${clean(q.syllabus_content)}

Context:
${clean(q.context)}

Maximum marks:
${maxMarks}

Model answer:
${clean(q.model_answer)}

Marking points:
${JSON.stringify(ensureArray(q.marking_points), null, 2)}

Accepted keywords:
${JSON.stringify(ensureArray(q.accepted_keywords), null, 2)}

Rejected phrases:
${JSON.stringify(ensureArray(q.rejected_phrases), null, 2)}

Common mistakes:
${JSON.stringify(ensureArray(q.common_mistakes), null, 2)}

Answer checking rules:
${JSON.stringify(ensureArray(q.answer_checking_rules), null, 2)}

Student answer:
${studentAnswer}

Return only the JSON object.`;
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

    await admin
      .from("ai_provider_status")
      .update(
        success
          ? {
              last_success_at: new Date().toISOString(),
              last_error: null,
              updated_at: new Date().toISOString(),
            }
          : {
              last_error: (error || "error").slice(0, 500),
              last_failure_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
      )
      .eq("provider", provider)
      .then(({ error: updateError }) => {
        if (updateError) {
          console.error("Provider status fallback update failed:", updateError.message);
        }
      });
  }
}

async function saveAttempt(args: {
  admin: ReturnType<typeof createClient>;
  userId: string;
  questionId: string;
  studentAnswer: string;
  result: MarkingResult;
}) {
  const { admin, userId, questionId, studentAnswer, result } = args;

  const possibleTables = ["question_attempts", "student_answers"];

  for (const table of possibleTables) {
    try {
      const { error } = await admin.from(table).insert({
        user_id: userId,
        question_id: questionId,
        student_answer: studentAnswer,
        points_awarded: result.pointsAwarded,
        max_marks: result.maxMarks,
        correct: result.correct,
        feedback: result.feedback,
        result,
        created_at: new Date().toISOString(),
      });

      if (!error) return;

      console.error(`${table} insert error:`, error.message);
    } catch (e) {
      console.error(`${table} insert failed:`, e);
    }
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse(
        {
          error: "Missing Supabase env vars: SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY",
        },
        500,
      );
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    });

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
      },
    });

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));

    const questionId = clean(body.questionId);
    const studentAnswer = clean(body.studentAnswer);

    if (!questionId || !studentAnswer || studentAnswer.length > 5000) {
      return jsonResponse({ error: "Invalid input" }, 400);
    }

    const { data: q, error: qErr } = await admin
      .from("zscribe_questions")
      .select(
        `
        id,
        subject,
        topic,
        subtopic,
        question_title,
        question_text,
        marks,
        command_word,
        assessment_objective,
        syllabus_content,
        context,
        model_answer,
        marking_points,
        accepted_keywords,
        rejected_phrases,
        common_mistakes,
        answer_checking_rules,
        explanation
      `,
      )
      .eq("id", questionId)
      .maybeSingle();

    if (qErr || !q) {
      console.error("zscribe_questions lookup error:", qErr?.message);

      return jsonResponse({ error: "Question not found" }, 404);
    }

    const maxMarks = Math.max(Number(q.marks || 0), 1);

    const { data: settings, error: settingsError } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      console.error("ai_settings lookup error:", settingsError.message);
    }

    if (settings?.ai_enabled === false) {
      const fallback = offlineMark({
        q,
        studentAnswer,
        maxMarks,
      });

      await saveAttempt({
        admin,
        userId: user.id,
        questionId,
        studentAnswer,
        result: fallback,
      });

      return jsonResponse(fallback);
    }

    const { data: statusRows, error: statusError } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until, billing_required, model_unavailable");

    if (statusError) {
      console.error("ai_provider_status lookup error:", statusError.message);
    }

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

    let finalResult: MarkingResult;

    try {
      const chosen = await callWithFallback(
        [
          {
            role: "system",
            content: buildSystemPrompt(),
          },
          {
            role: "user",
            content: buildUserPrompt({
              q,
              studentAnswer,
              maxMarks,
            }),
          },
        ],
        {
          functionName: "check-answer",
          userId: user.id,
          priority,
          allowLovable,
          enabledMap,
          recordStatus: (provider: string, success: boolean, error?: string) => {
            recordProviderStatus({
              admin,
              provider,
              success,
              error,
            });
          },
        },
      );

      const parsed = safeJSON(chosen.text);

      if (!parsed || typeof parsed !== "object") {
        throw new Error("AI marker returned invalid JSON");
      }

      finalResult = normalizeResult(parsed, maxMarks, chosen.provider || "ai-router", chosen.model || "unknown");
    } catch (e) {
      console.error("AI marking failed:", e);

      const fallback = offlineMark({
        q,
        studentAnswer,
        maxMarks,
      });

      finalResult = {
        ...fallback,
        feedback: isCreditsExhaustedError(e)
          ? "AI markers are out of credits or rate limited. This answer was marked using offline keyword matching."
          : fallback.feedback,
      };
    }

    await saveAttempt({
      admin,
      userId: user.id,
      questionId,
      studentAnswer,
      result: finalResult,
    });

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "check_answer",
        provider: finalResult.provider,
        model: finalResult.model,
        subject: q.subject,
        topic: q.topic,
        subtopic: q.subtopic,
        estimated_tokens: Math.ceil(
          (studentAnswer.length + clean(q.question_text).length + clean(q.model_answer).length) / 4,
        ),
        created_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        if (error) {
          console.error("ai_usage insert error:", error.message);
        }
      });

    return jsonResponse(finalResult);
  } catch (e) {
    console.error("check-answer error:", e);

    return jsonResponse(
      {
        error: e instanceof Error ? e.message : "Unknown error",
      },
      500,
    );
  }
});
