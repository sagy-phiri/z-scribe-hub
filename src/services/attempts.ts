import { supabase } from "@/integrations/supabase/client";

export interface AttemptInput {
  source: "practice" | "paper" | "exam" | "assessment";
  questionRef: string;
  subjectKey: string;
  topicId: string;
  subtopic: string;
  marksAwarded: number;
  marksMax: number;
  isCorrect: boolean;
  answer: string;
  feedback: Record<string, unknown>;
}

export interface AttemptResult {
  xp_gained: number;
  total_xp: number;
  streak: number;
  subtopic_mastery: number;
}

const QUEUE_KEY = "zscribe_pending_attempts";

export function readPendingAttempts(): Array<AttemptInput & { queuedAt: string }> {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

function writeQueue(queue: Array<AttemptInput & { queuedAt: string }>) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function queueAttempt(attempt: AttemptInput) {
  const queue = readPendingAttempts();
  queue.push({ ...attempt, queuedAt: new Date().toISOString() });
  writeQueue(queue);
}

export async function flushPendingAttempts(): Promise<number> {
  const queue = readPendingAttempts();
  if (!queue.length) return 0;

  let flushed = 0;
  const remaining: Array<AttemptInput & { queuedAt: string }> = [];
  for (const item of queue) {
    try {
      await (supabase.rpc as any)("record_attempt", attemptRpcArgs(item));
      flushed += 1;
    } catch {
      remaining.push(item);
    }
  }
  writeQueue(remaining);
  return flushed;
}

function attemptRpcArgs(attempt: AttemptInput) {
  return {
    p_source: attempt.source,
    p_question_ref: attempt.questionRef,
    p_subject_key: attempt.subjectKey,
    p_topic_id: attempt.topicId,
    p_subtopic: attempt.subtopic,
    p_marks_awarded: attempt.marksAwarded,
    p_marks_max: attempt.marksMax,
    p_is_correct: attempt.isCorrect,
    p_answer: attempt.answer,
    p_feedback: attempt.feedback,
  };
}

export async function recordAttempt(attempt: AttemptInput): Promise<AttemptResult | null> {
  try {
    const { data, error } = await (supabase.rpc as any)("record_attempt", attemptRpcArgs(attempt));
    if (error) throw error;
    return (Array.isArray(data) ? data[0] : data) as AttemptResult;
  } catch (firstError) {
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      const { data, error } = await (supabase.rpc as any)("record_attempt", attemptRpcArgs(attempt));
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) as AttemptResult;
    } catch {
      queueAttempt(attempt);
      return null;
    }
  }
}

export function startAttemptQueueFlusher() {
  const flush = () => {
    if (navigator.onLine) void flushPendingAttempts();
  };
  window.addEventListener("online", flush);
  flush();
  return () => window.removeEventListener("online", flush);
}
