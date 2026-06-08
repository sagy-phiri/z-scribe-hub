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

// -------- Lenient normalization & rule-based pre-check --------
const HARMLESS = new Set([
  "stain","stains","the","a","an","of","is","are","was","were","be","to","in","on","for",
  "and","or","with","without","just","some","any","kind","type","types","sort","sorts",
  "example","examples","eg","ie","also","really","very","mark","marks","answer","my","your","its","it",
]);
function singularize(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 3 && w.endsWith("es") && !w.endsWith("ses")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
function normalizeAnswer(raw: string): string {
  return String(raw || "").toLowerCase()
    .replace(/[^a-z0-9₂₃²³\s-]/g, " ")
    .split(/\s+/).map(singularize)
    .filter((w) => w && !HARMLESS.has(w))
    .join(" ").trim();
}
function lev(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length || !b.length) return Math.max(a.length, b.length);
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0]; dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i];
      dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = tmp;
    }
  }
  return dp[a.length];
}
function fuzzyEq(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const len = Math.max(a.length, b.length);
  if (len <= 4) return a === b;
  const d = lev(a, b);
  return d <= (len <= 6 ? 1 : len <= 10 ? 2 : 3);
}

/** Build full set of accepted-answer phrases, including alternatives parsed from model_answer. */
function deriveAcceptedPhrases(q: any): string[] {
  const out: string[] = [];
  const push = (s: any) => { const t = clean(s); if (t) out.push(t); };
  ensureArray(q.accepted_keywords).forEach(push);
  ensureArray(q.marking_points).forEach((p: any) => push(p?.point || p?.text || p));
  ensureArray(q.answer_checking_rules).forEach((r: any) => push(r?.rule || r?.text || r));
  const ma = clean(q.model_answer);
  if (ma) {
    push(ma);
    ma.split(/\s+or\s+|[,/;]| and (?:also )?/i)
      .map((s) => s.replace(/\.$/, "").trim())
      .filter((s) => s && s.length < 80)
      .forEach(push);
  }
  return [...new Set(out)];
}

interface RuleHit {
  matched: boolean; matchedPhrase?: string;
  matchedVia?: "exact" | "contains" | "token-overlap" | "fuzzy";
  pointsAwarded: number; reason: string;
}

/** Lenient rule check — rewards meaning over exact wording. */
function ruleCheck(q: any, studentAnswer: string, maxMarks: number): RuleHit {
  const studentNorm = normalizeAnswer(studentAnswer);
  if (!studentNorm) return { matched: false, pointsAwarded: 0, reason: "Empty answer." };
  const studentTokens = new Set(studentNorm.split(/\s+/).filter(Boolean));

  const phrases = deriveAcceptedPhrases(q);
  const markingPoints = ensureArray(q.marking_points)
    .map((p: any) => ({ text: clean(p?.point || p?.text || p), mark: Number(p?.mark || 1) }))
    .filter((p) => p.text);

  // 1) Whole-phrase match (each accepted phrase, normalised).
  for (const phrase of phrases) {
    const pn = normalizeAnswer(phrase);
    if (!pn) continue;
    if (studentNorm === pn) return { matched: true, matchedPhrase: phrase, matchedVia: "exact", pointsAwarded: maxMarks, reason: `Exact meaning match with "${phrase}".` };
    if (studentNorm.includes(pn) || pn.includes(studentNorm)) {
      return { matched: true, matchedPhrase: phrase, matchedVia: "contains", pointsAwarded: maxMarks, reason: `Student answer matches accepted answer "${phrase}".` };
    }
    const ptoks = pn.split(/\s+/).filter(Boolean);
    if (ptoks.length <= 2 && studentTokens.size <= 3) {
      if (ptoks.every((pt) => [...studentTokens].some((st) => fuzzyEq(st, pt)))) {
        return { matched: true, matchedPhrase: phrase, matchedVia: "fuzzy", pointsAwarded: maxMarks, reason: `Close spelling match with "${phrase}".` };
      }
    }
  }

  // 2) Multi-mark: tally marking-point token overlap.
  if (markingPoints.length > 0 && maxMarks > 1) {
    let scored = 0;
    for (const mp of markingPoints) {
      const mpToks = normalizeAnswer(mp.text).split(/\s+/).filter((t) => t.length >= 3);
      if (!mpToks.length) continue;
      const hits = mpToks.filter((t) => [...studentTokens].some((st) => fuzzyEq(st, t))).length;
      if (hits / mpToks.length >= 0.5) scored += mp.mark;
    }
    if (scored > 0) {
      return { matched: scored >= maxMarks, matchedVia: "token-overlap",
        pointsAwarded: Math.min(maxMarks, scored),
        reason: `Matched ${scored}/${maxMarks} marking points by meaning.` };
    }
  }
  return { matched: false, pointsAwarded: 0, reason: "No accepted phrase or marking point matched." };
}

function offlineMark(q: any, studentAnswer: string, maxMarks: number): MarkingResult {
  const rule = ruleCheck(q, studentAnswer, maxMarks);
  const phrases = deriveAcceptedPhrases(q);
  const status = statusFromMarks(rule.pointsAwarded, maxMarks);
  const correct = rule.pointsAwarded >= maxMarks && maxMarks > 0;
  return normalizeResult({
    pointsAwarded: rule.pointsAwarded, status,
    gotRight: correct ? [`"${studentAnswer}" is an accepted answer.`]
            : rule.pointsAwarded > 0 ? ["You included part of the expected idea."] : [],
    lostMarks: correct ? [] : [`Your answer didn't clearly match the expected idea.`],
    modelAnswer: clean(q.model_answer),
    acceptedAnswers: phrases.slice(0, 6),
    improvementTip: correct ? "Nice — keep using these specific terms."
                            : "Look at the model answer and try one of the accepted alternatives next time.",
    teacherExplanation: correct
      ? `Correct — "${studentAnswer}" matches the accepted answer.`
      : "I marked this without the AI examiner. Compare your answer with the accepted alternatives below.",
    examinerNote: "", confidence: correct ? "high" : "low",
    feedback: correct ? "Correct." : "Compare with the accepted answers.",
    improvementTips: "Use a specific accepted term from the marking scheme.",
    marksBreakdown: [], missingPoints: [], matchedKeywords: rule.matchedPhrase ? [rule.matchedPhrase] : [],
    fallback: true,
  }, q, studentAnswer, maxMarks, "rule-marker", rule.matchedVia || "rules");
}

function buildSystemPrompt() {
  return `You are a fair, encouraging LGCSE examiner.

GOLDEN RULE: Award marks for correct MEANING, not exact wording.

LENIENCY RULES:
- For 1-mark "state/name/give" questions, ANY correct example or accepted keyword earns the full mark — even a single word.
- Accept synonyms, singular/plural, spelling slips, short answers, and valid examples not explicitly listed if they are scientifically correct.
- Do NOT punish the student for omitting words like "stain", "the", "a", etc.
- Only award 0 when the student's idea is genuinely wrong (different concept).
- For multi-mark questions, award each marking point independently. The student does NOT need to repeat the full model answer.
- "denatures / changes shape / active site no longer fits" all earn the denaturation mark. "dies / breaks / dead" is partial — kindly suggest "denatures".

PAIRED ANSWERS (e.g. "enzyme + stain type"): the pair only counts if BOTH parts are scientifically correct (e.g. "amylase + grease" = 0; correct: amylase + starch / lipase + grease).

TONE: warm, specific, encouraging. Never say "no marking points detected". When the answer is correct, say so clearly and briefly. When wrong, kindly explain the key idea they missed and give the correct answer.

WORKED EXAMPLES:
- Q: "State a type of protein stain that protease breaks down." (1 mark)
  - "Blood" → 1/1. Blood is a valid protein stain.
  - "Egg yolk" → 1/1. Egg yolk is a valid protein stain.
  - "Milk" / "meat stain" / "sweat" → 1/1.
  - "Oil" or "grease" → 0/1. Oil/fat is broken down by lipase, not protease.
- Q: "Explain why biological washing powder is less effective at very high temperature." (multi-mark)
  - "The enzyme denatures and the active site changes shape" → full marks.
  - "The enzyme dies" → partial. Kindly say: use "denatures" and explain the active site changes shape so the substrate no longer fits.

Return VALID JSON ONLY (no markdown, no prose outside JSON) with EXACTLY these keys:
{
  "status": "correct" | "partial" | "incorrect",
  "pointsAwarded": <integer 0..maxMarks>,
  "correct": <true only if pointsAwarded === maxMarks>,
  "gotRight": ["short bullet of what they got right; [] if nothing"],
  "lostMarks": ["short bullet naming the key idea missing AND the correct fact"],
  "modelAnswer": "the model answer in 1-2 short sentences",
  "acceptedAnswers": ["other accepted alternatives a student could write"],
  "improvementTip": "ONE concrete tip for next time, simple language",
  "teacherExplanation": "1-2 sentences in a caring teacher voice, addressing their EXACT wording",
  "examinerNote": "optional examiner-style note or empty string",
  "confidence": "high" | "medium" | "low",
  "marksBreakdown": [{"point":"...","awarded":true,"mark":1,"reason":"..."}],
  "missingPoints": ["..."],
  "matchedKeywords": ["..."],
  "feedback": "one-sentence summary",
  "improvementTips": "same as improvementTip"
}`;
}

function buildUserPrompt(q: any, studentAnswer: string, maxMarks: number, ruleHint: RuleHit, derived: string[]) {
  const hint = ruleHint.matched
    ? `RULE-CHECK SAYS: ALREADY CORRECT (matched "${ruleHint.matchedPhrase}" via ${ruleHint.matchedVia}). You may only LOWER this score if the answer is scientifically wrong; otherwise award full marks.`
    : ruleHint.pointsAwarded > 0
    ? `RULE-CHECK SAYS: partial (${ruleHint.pointsAwarded}/${maxMarks}). Do not go below this unless the answer is wrong.`
    : `RULE-CHECK: no automatic match — judge by meaning.`;

  return `Mark this student's answer.

Question:
${clean(q.question_text)}

Subject/topic/subtopic: ${clean(q.subject)} > ${clean(q.topic)} > ${clean(q.subtopic)}
Command word: ${clean(q.command_word)}
Maximum marks: ${maxMarks}

Model answer:
${clean(q.model_answer)}

Marking points:
${JSON.stringify(ensureArray(q.marking_points), null, 2)}

Accepted keywords / alternatives (from DB + parsed from model answer):
${JSON.stringify(derived, null, 2)}

Rejected phrases:
${JSON.stringify(ensureArray(q.rejected_phrases), null, 2)}

Common mistakes:
${JSON.stringify(ensureArray(q.common_mistakes), null, 2)}

${hint}

STUDENT'S ANSWER (mark exactly this, leniently for meaning):
"""${studentAnswer}"""

Return only the JSON object.`;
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

    // -------- Step 1: lenient rule pre-check --------
    const rule = ruleCheck(q, studentAnswer, maxMarks);
    const derived = deriveAcceptedPhrases(q);
    const debug = {
      ruleMatched: rule.matched,
      matchedPhrase: rule.matchedPhrase || null,
      matchedVia: rule.matchedVia || null,
      rulePoints: rule.pointsAwarded,
      reason: rule.reason,
      acceptedPhrasesUsed: derived.slice(0, 10),
    };

    // For 1-mark questions, if the rule check matched cleanly, short-circuit (saves AI quota).
    if (rule.matched && maxMarks === 1) {
      const out = offlineMark(q, studentAnswer, maxMarks);
      return jsonResponse({ ...out, debug, marker: "rule-only" });
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (settings?.ai_enabled === false) {
      return jsonResponse({ ...offlineMark(q, studentAnswer, maxMarks), debug, marker: "rule-only" });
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
          { role: "user", content: buildUserPrompt(q, studentAnswer, maxMarks, rule, derived) },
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

      // FLOOR by rule score — never let AI mark below a confirmed rule match.
      if (rule.pointsAwarded > finalResult.pointsAwarded) {
        finalResult.pointsAwarded = rule.pointsAwarded;
        finalResult.status = statusFromMarks(rule.pointsAwarded, maxMarks);
        finalResult.correct = rule.pointsAwarded >= maxMarks;
        finalResult.percentage = Math.round((rule.pointsAwarded / maxMarks) * 100);
        if (rule.matched && rule.matchedPhrase && !finalResult.gotRight.length) {
          finalResult.gotRight = [`"${studentAnswer}" matches accepted answer "${rule.matchedPhrase}".`];
        }
      }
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

    return jsonResponse({ ...finalResult, debug, marker: "rule+ai" });

  } catch (e) {
    console.error("check-answer error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
