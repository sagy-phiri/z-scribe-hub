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
  "qwen","dashscope","groq","openrouter","mistral","gemini","openai",
  "cohere","deepseek","fireworks","cerebras","together","huggingface","nvidia","lovable",
];

type Status = "correct" | "partial" | "incorrect";

type MarkingResult = {
  pointsAwarded: number;
  maxMarks: number;
  correct: boolean;
  status: Status;
  percentage: number;
  grade: "excellent" | "good" | "partial" | "weak" | "incorrect";
  // Rich teacher-style fields
  studentAnswer: string;
  gotRight: string[];
  lostMarks: string[];
  modelAnswer: string;
  acceptedAnswers: string[];
  improvementTip: string;
  teacherExplanation: string;
  examinerNote: string;
  confidence: "high" | "medium" | "low";
  // Back-compat
  feedback: string;
  improvementTips: string;
  marksBreakdown: { point: string; awarded: boolean; mark: number; reason: string }[];
  missingPoints: string[];
  matchedKeywords: string[];
  provider: string;
  model: string;
  fallback?: boolean;
};

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const clean = (v: unknown) => String(v || "").trim();

function ensureArray(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try { const p = JSON.parse(value); if (Array.isArray(p)) return p; } catch { return [value.trim()]; }
  }
  return [];
}

function normalizePriority(value: unknown): string[] {
  if (Array.isArray(value) && value.length) return value.map((v) => clean(v).toLowerCase()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try { const p = JSON.parse(value); if (Array.isArray(p)) return p.map((v) => clean(v).toLowerCase()).filter(Boolean); }
    catch { return value.split(",").map((v) => clean(v).toLowerCase()).filter(Boolean); }
  }
  return DEFAULT_PROVIDER_PRIORITY;
}

function safeJSON(text: string): any | null {
  try { return JSON.parse(text); } catch {}
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch {} }
  const i = text.indexOf("{"); const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

const clamp = (v: number, min: number, max: number) => Number.isNaN(v) ? min : Math.min(Math.max(v, min), max);

function statusFromMarks(points: number, max: number): Status {
  if (max <= 0) return "incorrect";
  if (points >= max) return "correct";
  if (points > 0) return "partial";
  return "incorrect";
}

function normalizeResult(raw: any, q: any, studentAnswer: string, maxMarks: number, provider: string, model: string): MarkingResult {
  const pointsAwarded = clamp(Number(raw?.pointsAwarded ?? 0), 0, maxMarks);
  const percentage = maxMarks > 0 ? Math.round((pointsAwarded / maxMarks) * 100) : 0;
  let grade: MarkingResult["grade"] = "incorrect";
  if (percentage >= 85) grade = "excellent";
  else if (percentage >= 65) grade = "good";
  else if (percentage >= 40) grade = "partial";
  else if (percentage > 0) grade = "weak";

  const status: Status =
    raw?.status === "correct" || raw?.status === "partial" || raw?.status === "incorrect"
      ? raw.status : statusFromMarks(pointsAwarded, maxMarks);

  const marksBreakdown = ensureArray(raw?.marksBreakdown).map((item: any) => ({
    point: clean(item?.point) || "Marking point",
    awarded: Boolean(item?.awarded),
    mark: Number(item?.mark || 1),
    reason: clean(item?.reason) || "Checked against the mark scheme.",
  }));

  const gotRight = ensureArray(raw?.gotRight).map(clean).filter(Boolean);
  const lostMarks = ensureArray(raw?.lostMarks).map(clean).filter(Boolean);
  const acceptedAnswers = ensureArray(raw?.acceptedAnswers).map(clean).filter(Boolean);
  const modelAnswer = clean(raw?.modelAnswer) || clean(q?.model_answer);
  const teacherExplanation = clean(raw?.teacherExplanation) || clean(raw?.feedback) ||
    "Let's look at this together. Re-read the question and match each idea in your answer to a specific marking point.";
  const improvementTip = clean(raw?.improvementTip) || clean(raw?.improvementTips) ||
    "Use precise subject terms and link each idea back to the command word.";
  const examinerNote = clean(raw?.examinerNote);
  const confidence: "high" | "medium" | "low" =
    raw?.confidence === "high" || raw?.confidence === "low" ? raw.confidence : "medium";

  return {
    pointsAwarded, maxMarks,
    correct: pointsAwarded >= maxMarks && maxMarks > 0,
    status, percentage, grade,
    studentAnswer,
    gotRight, lostMarks,
    modelAnswer, acceptedAnswers,
    improvementTip, teacherExplanation, examinerNote, confidence,
    feedback: clean(raw?.feedback) || teacherExplanation,
    improvementTips: improvementTip,
    marksBreakdown,
    missingPoints: ensureArray(raw?.missingPoints).map(clean).filter(Boolean),
    matchedKeywords: ensureArray(raw?.matchedKeywords).map(clean).filter(Boolean),
    provider, model,
    fallback: Boolean(raw?.fallback || false),
  };
}

function keywordsFromQuestion(q: any): string[] {
  const accepted = ensureArray(q.accepted_keywords);
  const markingPoints = ensureArray(q.marking_points);
  const answerRules = ensureArray(q.answer_checking_rules);
  const rawWords = [
    ...accepted.map((i) => clean(i)),
    ...markingPoints.map((i: any) => clean(i?.point || i)),
    ...answerRules.map((i: any) => clean(i?.rule || i)),
    clean(q.model_answer),
  ].join(" ");
  const stop = new Set(["this","that","with","from","they","them","then","than","must","should","would","could","answer","student","question","mark","marks","point","correct","explain","describe","state","calculate","because","therefore","which","where","when","what","about"]);
  return rawWords.toLowerCase().split(/[^a-z0-9₂₃²³]+/i).map((w) => w.trim())
    .filter((w) => w.length > 3 && !stop.has(w)).slice(0, 80);
}

function offlineMark(q: any, studentAnswer: string, maxMarks: number): MarkingResult {
  const ans = studentAnswer.toLowerCase();
  const markingPoints = ensureArray(q.marking_points);
  const rules = ensureArray(q.answer_checking_rules);
  const keywords = keywordsFromQuestion(q);
  const matchedKeywords = [...new Set(keywords.filter((k) => ans.includes(k.toLowerCase())))];
  const keywordScore = keywords.length
    ? matchedKeywords.length / Math.min(keywords.length, Math.max(4, maxMarks * 3)) : 0;
  let estimated = clamp(Math.round(keywordScore * maxMarks), 0, maxMarks);
  if (studentAnswer.trim().length < 5) estimated = 0;

  const pointsToUse = markingPoints.length > 0 ? markingPoints : rules;
  const marksBreakdown = pointsToUse.slice(0, Math.max(maxMarks, 1)).map((item: any, idx: number) => {
    const point = clean(item?.point || item?.rule || item);
    const awarded = idx < estimated;
    return {
      point: point || `Marking point ${idx + 1}`,
      awarded, mark: Number(item?.mark || item?.marks || 1),
      reason: awarded ? "Likely matched by keywords in your answer." : "Not clearly found in your answer.",
    };
  });
  const missingPoints = marksBreakdown.filter((m) => !m.awarded).map((m) => m.point);
  const modelAnswer = clean(q.model_answer);
  const status = statusFromMarks(estimated, maxMarks);

  return normalizeResult({
    pointsAwarded: estimated, status,
    gotRight: matchedKeywords.length ? [`You used relevant terms like: ${matchedKeywords.slice(0,3).join(", ")}.`] : [],
    lostMarks: missingPoints.length ? [`Your answer didn't clearly cover: ${missingPoints.slice(0,3).join("; ")}.`] : [],
    modelAnswer,
    acceptedAnswers: ensureArray(q.accepted_keywords).map(clean).filter(Boolean).slice(0,5),
    improvementTip: "Add the specific terms from the marking scheme and link each idea back to the question's command word.",
    teacherExplanation: "I marked this offline because the AI grader is unavailable. Compare your answer to the model answer and try to include the missing ideas next time.",
    examinerNote: "",
    confidence: "low",
    feedback: "Marked offline using keyword matching — this is an estimate.",
    improvementTips: "Compare with the model answer and add missing keywords.",
    marksBreakdown, missingPoints, matchedKeywords,
    fallback: true,
  }, q, studentAnswer, maxMarks, "local-fallback", "keyword-matcher");
}

function buildSystemPrompt() {
  return `You are Z-Scribe AI Marker — a warm, specific LGCSE teacher.

Mark the student's answer fairly against the stored marking scheme.

CRITICAL RULES:
- Use ONLY the stored mark scheme. Never invent marks. Never exceed maxMarks.
- Address the STUDENT'S EXACT ANSWER. No generic feedback.
- For PAIRED questions (e.g. enzyme + stain type), the pair mark only counts if BOTH parts match correctly. If they wrote "amylase - grease", award 0 for that pair and explain: amylase removes starch, lipase removes grease/fat.
- If the student named a correct keyword but paired it wrongly, name the mismatch in lostMarks AND teacherExplanation.
- Use simple language an LGCSE student will understand.
- Be honest but kind. Never say "no marking points detected" — explain WHY they lost marks and what the right answer is.
- Return VALID JSON ONLY. No markdown. No prose outside JSON.

JSON shape (return EXACTLY these keys):
{
  "status": "correct" | "partial" | "incorrect",
  "pointsAwarded": <integer 0..maxMarks>,
  "correct": <true only if pointsAwarded === maxMarks>,
  "gotRight": ["short bullet of what they got right; [] if nothing"],
  "lostMarks": ["short bullet naming the mistake AND the correct fact"],
  "modelAnswer": "the model answer in 1-2 short sentences",
  "acceptedAnswers": ["other accepted alternative correct answers from the mark scheme"],
  "improvementTip": "ONE concrete tip for next time, simple language",
  "teacherExplanation": "2-3 sentences in a caring teacher voice, addressing their EXACT wording",
  "examinerNote": "optional examiner-style note or empty string",
  "confidence": "high" | "medium" | "low",
  "marksBreakdown": [{"point":"...","awarded":true,"mark":1,"reason":"..."}],
  "missingPoints": ["..."],
  "matchedKeywords": ["..."],
  "feedback": "one-sentence summary",
  "improvementTips": "same as improvementTip"
}`;
}

function buildUserPrompt(q: any, studentAnswer: string, maxMarks: number) {
  return `Mark this student's answer.

Question:
${clean(q.question_text)}

Subject/topic/subtopic:
${clean(q.subject)} > ${clean(q.topic)} > ${clean(q.subtopic)}

Command word: ${clean(q.command_word)}
Assessment objective: ${clean(q.assessment_objective)}
Syllabus content: ${clean(q.syllabus_content)}
Context: ${clean(q.context)}

Maximum marks: ${maxMarks}

Model answer:
${clean(q.model_answer)}

Marking points:
${JSON.stringify(ensureArray(q.marking_points), null, 2)}

Accepted keywords / alternatives:
${JSON.stringify(ensureArray(q.accepted_keywords), null, 2)}

Rejected phrases:
${JSON.stringify(ensureArray(q.rejected_phrases), null, 2)}

Common mistakes:
${JSON.stringify(ensureArray(q.common_mistakes), null, 2)}

Answer checking rules:
${JSON.stringify(ensureArray(q.answer_checking_rules), null, 2)}

STUDENT'S ANSWER (mark exactly this):
"""${studentAnswer}"""

Return only the JSON object described in the system prompt.`;
}

async function recordProviderStatus(args: { admin: any; provider: string; success: boolean; error?: string }) {
  const { admin, provider, success, error } = args;
  if (!provider) return;
  try {
    if (success) { await admin.rpc("record_provider_success", { p_provider: provider }); return; }
    const msg = (error || "").toLowerCase();
    await admin.rpc("record_provider_failure", {
      p_provider: provider, p_error: error || "error",
      p_rate_limited: msg.includes("429") || msg.includes("rate") || msg.includes("quota") || msg.includes("limit"),
      p_balance_issue: msg.includes("402") || msg.includes("balance") || msg.includes("credit") || msg.includes("billing") || msg.includes("insufficient"),
    });
  } catch (e) { console.error("Provider status RPC failed:", e); }
}

async function loadQuestion(admin: any, questionId: string): Promise<any | null> {
  const { data: zsQ } = await admin.from("zscribe_questions").select(`
      id, subject, topic, subtopic, question_title, question_text, marks,
      command_word, assessment_objective, syllabus_content, context,
      model_answer, marking_points, accepted_keywords, rejected_phrases,
      common_mistakes, answer_checking_rules, explanation
    `).eq("id", questionId).maybeSingle();
  if (zsQ) return zsQ;

  const { data: legacyQ } = await admin.from("practice_questions").select("*").eq("id", questionId).maybeSingle();
  if (!legacyQ) return null;
  return {
    id: legacyQ.id,
    subject: legacyQ.subject_key,
    topic: legacyQ.topic_id,
    subtopic: legacyQ.subtopic,
    question_text: legacyQ.question_text,
    marks: legacyQ.marks,
    command_word: "",
    assessment_objective: "",
    syllabus_content: "",
    context: "",
    model_answer: legacyQ.model_answer || "",
    marking_points: (ensureArray(legacyQ.marking_scheme) as any[]).map((p) =>
      typeof p === "string" ? { point: p, mark: 1 } : p),
    accepted_keywords: [],
    rejected_phrases: [],
    common_mistakes: legacyQ.common_mistake ? [legacyQ.common_mistake] : [],
    answer_checking_rules: [],
    explanation: legacyQ.explanation || legacyQ.examiner_notes || "",
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: "Missing env" }, 500);

    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

    const { data: { user }, error: userError } = await authClient.auth.getUser();
    if (userError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const questionId = clean(body.questionId);
    const studentAnswer = clean(body.studentAnswer);
    if (!questionId || !studentAnswer || studentAnswer.length > 5000) return jsonResponse({ error: "Invalid input" }, 400);

    const q = await loadQuestion(admin, questionId);
    if (!q) return jsonResponse({ error: "Question not found" }, 404);

    const maxMarks = Math.max(Number(q.marks || 0), 1);

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    if (settings?.ai_enabled === false) {
      return jsonResponse(offlineMark(q, studentAnswer, maxMarks));
    }

    const { data: statusRows } = await admin.from("ai_provider_status")
      .select("provider, enabled, cooldown_until, billing_required, model_unavailable");
    const now = Date.now();
    const enabledMap = new Map<string, boolean>();
    (statusRows ?? []).forEach((row: any) => {
      const cooldownActive = row.cooldown_until && new Date(row.cooldown_until).getTime() > now;
      enabledMap.set(row.provider,
        Boolean(row.enabled) && !cooldownActive && !Boolean(row.billing_required) && !Boolean(row.model_unavailable));
    });

    const priority = normalizePriority(settings?.default_provider_priority);
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let finalResult: MarkingResult;
    try {
      const chosen = await callWithFallback(
        [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: buildUserPrompt(q, studentAnswer, maxMarks) },
        ],
        {
          functionName: "check-answer", userId: user.id, priority, allowLovable, enabledMap,
          recordStatus: (provider: string, success: boolean, error?: string) =>
            recordProviderStatus({ admin, provider, success, error }),
        },
      );
      const parsed = safeJSON(chosen.text);
      if (!parsed || typeof parsed !== "object") throw new Error("AI marker returned invalid JSON");
      finalResult = normalizeResult(parsed, q, studentAnswer, maxMarks, chosen.provider || "ai-router", chosen.model || "unknown");
    } catch (e) {
      console.error("AI marking failed:", e);
      const fb = offlineMark(q, studentAnswer, maxMarks);
      finalResult = {
        ...fb,
        teacherExplanation: isCreditsExhaustedError(e)
          ? "AI markers are out of credits right now, so I marked this using keyword matching. Compare your answer with the model answer below."
          : fb.teacherExplanation,
      };
    }

    admin.from("ai_usage").insert({
      user_id: user.id, task_type: "check_answer",
      provider: finalResult.provider, model: finalResult.model,
      subject: q.subject, topic: q.topic, subtopic: q.subtopic,
      estimated_tokens: Math.ceil((studentAnswer.length + clean(q.question_text).length + clean(q.model_answer).length) / 4),
      created_at: new Date().toISOString(),
    }).then(({ error }: any) => { if (error) console.error("ai_usage insert error:", error.message); });

    return jsonResponse(finalResult);
  } catch (e) {
    console.error("check-answer error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
