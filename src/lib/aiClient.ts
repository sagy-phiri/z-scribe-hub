import { supabase } from "@/integrations/supabase/client";
import { loadUnifiedChapterByNames } from "@/lib/syllabusChapters";
import { buildLocalSummary } from "@/lib/localSummaryEngine";

export type AiMode = "full" | "limited" | "no_ai";
export type AiSource = "db" | "cache" | "ai" | "fallback";

export interface AiResponse<T = any> {
  mode: AiMode;
  source: AiSource;
  ok: boolean;
  message?: string;
  data: T;
  remaining?: number;
  globalRemaining?: number;
}

const FRIENDLY_FALLBACK =
  "AI help is temporarily paused, but Z-Scribe still works. Continue with summaries, practice questions, model answers, and progress tracking.";

const LOCAL_SUMMARY_FALLBACK =
  "This summary was built locally from the syllabus content points, so no paid AI service was required.";

interface RouterArgs {
  task_type: "summary" | "question" | "explanation" | "hint" | "chat" | "marking_feedback";
  subject?: string;
  topic?: string;
  subtopic?: string;
  input?: string;
  messages?: { role: string; content: string }[];
  difficulty?: string;
  count?: number;
  force_refresh?: boolean;
  admin_generate?: boolean;
}

/** Single typed entry point for all AI calls. Never throws — always returns a structured response. */
export async function callAi<T = any>(args: RouterArgs): Promise<AiResponse<T>> {
  const localSummary = async (): Promise<AiResponse<T> | null> => {
    if (args.task_type !== "summary" || !args.subject || !args.topic || !args.subtopic) return null;
    try {
      const chapter = await loadUnifiedChapterByNames(args.subject, args.topic, args.subtopic);
      const summary = buildLocalSummary(chapter);
      if (!summary) return null;
      return {
        mode: "no_ai",
        source: "fallback",
        ok: false,
        message: LOCAL_SUMMARY_FALLBACK,
        data: { summary, source: "local" } as T,
      };
    } catch {
      return null;
    }
  };

  try {
    const { data, error } = await supabase.functions.invoke("zscribe-ai-router", { body: args });
    if (error) {
      return (await localSummary()) || { mode: "no_ai", source: "fallback", ok: false, message: FRIENDLY_FALLBACK, data: {} as T };
    }
    const r = (data ?? {}) as any;
    const isFallback = r.source === "fallback";
    if (isFallback || r.error || r.code === "AI_PROVIDER_UNAVAILABLE" || r.code === "AI_CREDITS_EXHAUSTED") {
      return (await localSummary()) || { mode: "no_ai", source: "fallback", ok: false, message: r.message || FRIENDLY_FALLBACK, data: r as T };
    }
    return {
      mode: (r.mode as AiMode) || "full",
      source: (r.source as AiSource) || "fallback",
      ok: !isFallback,
      message: r.message,
      data: r as T,
      remaining: r.remaining,
      globalRemaining: r.global_remaining,
    };
  } catch {
    return (await localSummary()) || { mode: "no_ai", source: "fallback", ok: false, message: FRIENDLY_FALLBACK, data: {} as T };
  }
}

export type MarkStatus = "correct" | "partial" | "incorrect";

export interface MarkResult {
  pointsAwarded: number;
  maxMarks: number;
  correct: boolean;
  status?: MarkStatus;
  studentAnswer?: string;
  gotRight?: string[];
  lostMarks?: string[];
  modelAnswer?: string | null;
  acceptedAnswers?: string[];
  improvementTip?: string;
  teacherExplanation?: string;
  examinerNote?: string;
  confidence?: "high" | "medium" | "low";
  // Back-compat
  feedback: string;
  improvementTips: string;
  matchedPoints?: string[];
  missingPoints?: string[];
  commonMistakes?: string[];
  explanation?: string | null;
  source: "keyword_marking" | "ai";
}


/**
 * @deprecated The standalone keyword-only `mark-answer` function has been removed.
 * Use `supabase.functions.invoke("check-answer", ...)` instead — it has built-in
 * rule-based pre-check, AI examiner, and offline fallback all in one path.
 */
export async function markAnswer(questionId: string, studentAnswer: string): Promise<MarkResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke("check-answer", {
      body: { questionId, studentAnswer },
    });
    if (error || !data) return null;
    return data as MarkResult;
  } catch { return null; }
}

export const AI_FRIENDLY_MESSAGES = {
  paused: FRIENDLY_FALLBACK,
  preparing: "This content is being prepared. You can still practise questions and review other topics.",
  questionsPreparing: "Questions for this subtopic are being prepared.",
  scannerDisabled: "Camera scanner is paused. You can still type your question into Chat.",
  noUses: "You've used today's AI help. You can still study saved summaries and questions.",
};
