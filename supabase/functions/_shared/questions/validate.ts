/// <reference lib="deno.ns" />

/**
 * Subject-aware question quality pipeline.
 *
 * Layers: structure → syllabus alignment → exam quality → subject validity
 *         → duplication → final quality score.
 *
 * Nothing is ever saved just because the model returned JSON.
 */

import { SubjectConfig } from "../subjects/config.ts";

/** Template / meta leakage that must never reach a student. */
export const GLOBAL_BANNED_PHRASES = [
  "is a biology syllabus area",
  "is a chemistry syllabus area",
  "is a physics syllabus area",
  "is a mathematics syllabus area",
  "explain explanation",
  "describe identify",
  "no part question text yet",
  "a correct answer should include",
  "using correct keywords",
  "basic recall",
  "application to a biological situation",
  "content point",
  "syllabus point",
  "question angle",
  "skill focus",
  "answer part a using the information given in the stem",
  "answer part b using the information given in the stem",
  "answer part c using the information given in the stem",
  "lorem ipsum",
  "placeholder",
  "todo",
  "your answer here...",
  "as an ai",
  "award marks for correct keywords",
];

const BELOW_TO_ABOVE: Record<string, string> = {
  "diagram below": "diagram above",
  "graph below": "graph above",
  "table below": "table above",
  "figure below": "figure above",
  "image below": "image above",
};

export interface QuestionCandidate {
  question_title?: string;
  question_stem?: string;
  question_text?: string;
  question_parts?: any[];
  question_format?: string;
  question_type?: string;
  command_word?: string;
  assessment_objective?: string;
  difficulty?: string;
  marks?: number;
  model_answer?: string;
  marking_points?: any[];
  accepted_keywords?: string[];
  answer_checking_rules?: string[];
  rejected_phrases?: string[];
  common_mistakes?: string[];
  explanation?: string;
  syllabus_content?: string;
  syllabus_skill?: string;
  context?: string;
  final_answer?: string;
  visual_required?: boolean;
  visual_type?: string;
  visual_prompt?: string;
  [k: string]: any;
}

export interface ValidationOutcome {
  ok: boolean;
  /** Hard failures — question is rejected. */
  errors: string[];
  /** Soft issues — reduce the quality score. */
  warnings: string[];
  score: number;
  fingerprint: string;
}

export function extractJson(raw: string): any | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/```json/gi, "").replace(/```/g, "").trim();
  try { return JSON.parse(cleaned); } catch { /* continue */ }
  for (const [open, close] of [["{", "}"], ["[", "]"]] as const) {
    const a = cleaned.indexOf(open);
    const b = cleaned.lastIndexOf(close);
    if (a >= 0 && b > a) {
      try { return JSON.parse(cleaned.slice(a, b + 1)); } catch { /* continue */ }
    }
  }
  return null;
}

export function normalizeText(text: string): string {
  let t = String(text ?? "");
  for (const [k, v] of Object.entries(BELOW_TO_ABOVE)) t = t.replace(new RegExp(k, "gi"), v);
  return t.trim();
}

export function normalizeCandidate(q: QuestionCandidate): QuestionCandidate {
  q.question_stem = normalizeText(q.question_stem ?? "");
  q.question_text = normalizeText(q.question_text ?? "");
  if (Array.isArray(q.question_parts)) {
    q.question_parts = q.question_parts.map((p: any) => ({
      ...p,
      question_text: normalizeText(p?.question_text ?? ""),
    }));
    if (q.question_parts.length === 1) {
      const only = q.question_parts[0];
      q.question_text = q.question_text || only?.question_text || "";
      q.model_answer = q.model_answer || only?.model_answer || "";
      if (!Array.isArray(q.marking_points) || q.marking_points.length === 0) {
        q.marking_points = Array.isArray(only?.marking_points) ? only.marking_points : [];
      }
      q.question_parts = [];
    }
  } else {
    q.question_parts = [];
  }
  q.question_format = (q.question_parts?.length ?? 0) >= 2 ? "stem_parts" : "single";
  return q;
}

/** Deterministic fingerprint over normalized subject + syllabus point + wording. */
export function fingerprint(subjectKey: string, pointId: string, q: QuestionCandidate): string {
  const parts = (q.question_parts ?? []).map((p: any) => String(p?.question_text ?? "")).join(" | ");
  const body = [q.question_stem ?? "", q.question_text ?? "", parts]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${subjectKey}::${pointId}::${body}`.slice(0, 400);
}

export function similarityHigh(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const words = (s: string) => new Set(s.split(/\W+/).filter((w) => w.length > 3));
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return false;
  let overlap = 0;
  for (const w of wa) if (wb.has(w)) overlap++;
  return overlap / Math.min(wa.size, wb.size) >= 0.75;
}

/** Verifies every "a op b = c" statement in the text is arithmetically true. */
export function checkArithmetic(text: string): string[] {
  const problems: string[] = [];
  const re = /(-?\d+(?:\.\d+)?)\s*([+\-×x*/÷])\s*(-?\d+(?:\.\d+)?)\s*=\s*(-?\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    const expected = Number(m[4]);
    const op = m[2];
    let actual: number | null = null;
    if (op === "+") actual = a + b;
    else if (op === "-") actual = a - b;
    else if (op === "×" || op === "x" || op === "*") actual = a * b;
    else if (op === "/" || op === "÷") actual = b === 0 ? null : a / b;
    if (actual === null) continue;
    const tol = Math.max(Math.abs(actual) * 0.01, 0.005);
    if (Math.abs(actual - expected) > tol) {
      problems.push(`arithmetic wrong: ${m[0]} (should be ${Number(actual.toFixed(4))})`);
    }
  }
  return problems;
}

const UNIT_RE = /\b(m|cm|mm|km|s|ms|min|h|kg|g|mg|n|j|kj|w|kw|v|mv|a|ma|ω|ohm|pa|kpa|hz|k|°c|mol|dm3|cm3|m\/s|m\/s2|n\/kg|j\/kg|mol\/dm3)\b/i;

/** Full quality pipeline. */
export function validateQuestion(
  q: QuestionCandidate,
  cfg: SubjectConfig,
  point: { text: string; commandWord?: string | null; vocabulary?: string[] },
): ValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!q || typeof q !== "object") {
    return { ok: false, errors: ["model output was not an object"], warnings, score: 0, fingerprint: "" };
  }

  const stem = String(q.question_stem ?? "");
  const text = String(q.question_text ?? "");
  const parts = Array.isArray(q.question_parts) ? q.question_parts : [];
  const allText = [stem, text, parts.map((p: any) => p?.question_text ?? "").join(" ")].join(" ");
  const low = allText.toLowerCase();
  const answerText = [
    String(q.model_answer ?? ""),
    (q.marking_points ?? []).map((p: any) => (typeof p === "string" ? p : JSON.stringify(p))).join(" "),
    parts.map((p: any) => `${p?.model_answer ?? ""} ${(p?.marking_points ?? []).join(" ")}`).join(" "),
    String(q.final_answer ?? ""),
  ].join(" ");

  // --- Layer 1: structure ---
  const banned = [...GLOBAL_BANNED_PHRASES, ...(cfg.bannedPhrases ?? [])];
  for (const bad of banned) if (low.includes(bad)) errors.push(`template leakage: "${bad}"`);
  if (answerText.toLowerCase().includes("award marks for correct keywords")) errors.push("generic filler mark scheme");

  if (!text.trim() && parts.length === 0) errors.push("no question text");
  if (parts.length === 0 && text.trim().length < 25) errors.push("question text too short to be an exam question");
  if (parts.length >= 2 && stem.trim().length < 25) errors.push("multi-part question has no usable stem");

  const marks = Number(q.marks ?? 0) || parts.reduce((n: number, p: any) => n + (Number(p?.marks) || 0), 0);
  if (!marks || marks < 1) errors.push("no marks assigned");
  if (marks > 0 && (marks < cfg.markRange[0] - 1 || marks > cfg.markRange[1] + 2)) {
    warnings.push(`marks (${marks}) outside the usual ${cfg.markRange[0]}-${cfg.markRange[1]} range`);
  }

  if (parts.length >= 2) {
    const partsTotal = parts.reduce((n: number, p: any) => n + (Number(p?.marks) || 0), 0);
    if (partsTotal !== marks) errors.push(`part marks (${partsTotal}) do not add up to total marks (${marks})`);
    const seen = new Set<string>();
    parts.forEach((p: any, i: number) => {
      const label = String(p?.label ?? i + 1);
      const pt = String(p?.question_text ?? "").trim();
      if (!pt) errors.push(`part ${label}: no question text`);
      else if (pt.length < 15) errors.push(`part ${label}: question text too short`);
      const key = pt.toLowerCase().replace(/\s+/g, " ");
      if (key && seen.has(key)) errors.push(`part ${label}: duplicated part text`);
      seen.add(key);
      if (!String(p?.model_answer ?? "").trim()) errors.push(`part ${label}: no answer`);
      if (!Array.isArray(p?.marking_points) || p.marking_points.length === 0) {
        errors.push(`part ${label}: no mark scheme`);
      } else if ((Number(p?.marks) || 1) > p.marking_points.length) {
        errors.push(`part ${label}: fewer mark points than marks`);
      }
    });
  } else {
    if (!String(q.model_answer ?? "").trim()) errors.push("no model answer");
    const mp = Array.isArray(q.marking_points) ? q.marking_points : [];
    if (mp.length === 0) errors.push("no mark scheme");
    else if (marks > mp.length) errors.push(`mark scheme has ${mp.length} points for ${marks} marks`);
  }

  if (!Array.isArray(q.accepted_keywords) || q.accepted_keywords.length === 0) warnings.push("no accepted keywords");
  if (!Array.isArray(q.answer_checking_rules) || q.answer_checking_rules.length === 0) warnings.push("no answer checking rules");
  if (!String(q.explanation ?? "").trim()) warnings.push("no student explanation");

  // --- Layer 2: syllabus alignment ---
  const pointWords = String(point.text ?? "")
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 4);
  const haystack = `${low} ${answerText.toLowerCase()}`;
  const hits = pointWords.filter((w) => haystack.includes(w)).length;
  if (pointWords.length >= 4 && hits === 0) errors.push("question does not touch its syllabus content point");
  else if (pointWords.length >= 6 && hits < 2) warnings.push("weak link to the syllabus content point");
  if (text && text.trim().toLowerCase() === String(point.text ?? "").trim().toLowerCase()) {
    errors.push("question is a verbatim copy of the syllabus wording");
  }

  // --- Layer 3: exam quality ---
  const cw = String(q.command_word ?? "").trim().toLowerCase();
  if (!cw) warnings.push("no command word");
  else if (!cfg.commandWords.some((w) => cw.includes(w) || w.includes(cw))) {
    warnings.push(`command word "${cw}" is unusual for ${cfg.name}`);
  }
  if (!["easy", "medium", "hard"].includes(String(q.difficulty ?? "").toLowerCase())) warnings.push("no difficulty set");
  if (!String(q.assessment_objective ?? "").trim()) warnings.push("no assessment objective");

  // --- Layer 4: subject validity (deterministic where possible) ---
  const checks = cfg.deterministicChecks ?? [];
  if (checks.includes("arithmetic")) {
    for (const p of checkArithmetic(`${allText} ${answerText}`)) errors.push(p);
  }
  if (checks.includes("numeric_answer")) {
    const wantsNumber = /calculate|find|determine|work out|how (much|many)|solve/i.test(allText);
    if (wantsNumber && !/-?\d/.test(answerText)) errors.push("calculation question has no numeric answer in the mark scheme");
    if (wantsNumber && !/-?\d/.test(allText)) errors.push("calculation question gives no numbers to work with");
  }
  if (checks.includes("units") && /calculate|determine|find/i.test(allText)) {
    if (!UNIT_RE.test(answerText)) warnings.push("calculated answer has no unit");
  }
  if (checks.includes("equation_format") && /equation/i.test(allText)) {
    if (!/(->|→|=)/.test(answerText)) warnings.push("chemical equation answer has no reaction arrow");
  }

  // --- Layer 6: score ---
  let score = 100 - warnings.length * 6 - errors.length * 25;
  if (parts.length >= 2) score += 2;
  score = Math.max(0, Math.min(100, score));

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    score,
    fingerprint: "",
  };
}
