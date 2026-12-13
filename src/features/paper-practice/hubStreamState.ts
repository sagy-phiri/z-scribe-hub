import type { PaperQuestion, PaperUploadState } from "./model";
import { adaptHubQuestion, upsertHubQuestion } from "./hubQuestion";

export interface HubStreamState {
  questions: PaperQuestion[];
  subjectCode?: string;
  progress: number;
  current?: string;
  done?: number;
  total?: number;
  message: string;
  error?: string;
  finished: boolean;
}

export function createHubStreamState(questions: PaperQuestion[] = [], subjectCode?: string): HubStreamState {
  return {
    questions,
    subjectCode,
    progress: 0,
    message: "Preparing classification.",
    finished: false,
  };
}

export function applyHubStreamEvent(
  state: HubStreamState,
  event: Record<string, unknown>,
  uploadId: string,
): HubStreamState {
  if (event.type === "log") {
    return {
      ...state,
      message: typeof event.message === "string" ? event.message : state.message,
    };
  }
  if (event.type === "progress") {
    return {
      ...state,
      progress: typeof event.pct === "number" && Number.isFinite(event.pct)
        ? Math.max(0, Math.min(99, Math.floor(event.pct)))
        : state.progress,
      current: typeof event.current === "string" ? event.current : state.current,
      done: typeof event.done === "number" ? event.done : state.done,
      total: typeof event.total === "number" ? event.total : state.total,
      message: typeof event.message === "string" ? event.message : state.message,
    };
  }
  if (event.type === "question") {
    const question = adaptHubQuestion(event.question, uploadId, state.subjectCode);
    return {
      ...state,
      questions: upsertHubQuestion(state.questions, question),
      message: `Received question ${question.number}; saving it to your upload.`,
    };
  }
  if (event.type === "error") {
    return {
      ...state,
      error: typeof event.friendly === "string"
        ? event.friendly
        : "The Hub reported a classification error.",
      message: typeof event.friendly === "string" ? event.friendly : "The Hub reported a classification error.",
    };
  }
  if (event.type === "done") {
    return {
      ...state,
      finished: true,
      total: typeof event.total === "number" ? event.total : state.total,
      message: "The Hub finished classifying the paper.",
    };
  }
  return state;
}

export function finishHubStream(state: HubStreamState, eofWithoutDone = false): {
  state: PaperUploadState;
  progress: number;
  error?: string;
  message: string;
} {
  const received = state.questions.filter((question) =>
    question.hubQuestionId && (!state.subjectCode || question.hubSubjectCode === state.subjectCode),
  ).length;
  if (eofWithoutDone || !state.finished) {
    return {
      state: "interrupted",
      progress: state.progress,
      error: state.error ?? "The Hub stream ended before completion. Questions already received are saved; select Retry classification to make a new attempt.",
      message: "Classification was interrupted before the Hub finished.",
    };
  }
  if (state.error) {
    return { state: received ? "partial" : "failed", progress: state.progress, error: state.error, message: state.error };
  }
  const expected = state.total ?? received;
  if (received !== expected) {
    const error = `The Hub reported ${expected} questions but ${received} were received.`;
    return { state: received ? "partial" : "failed", progress: state.progress, error, message: error };
  }
  return {
    state: "completed",
    progress: 100,
    message: `Classification completed with ${received} questions.`,
  };
}
