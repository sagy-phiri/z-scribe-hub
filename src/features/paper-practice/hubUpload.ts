import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { Paper, PaperQuestion, PaperUploadState } from "./model";
import { applyHubStreamEvent, createHubStreamState, finishHubStream } from "./hubStreamState";
import { readHubNdjson } from "./hubNdjson";
import { saveLocal } from "./storage";

const MAX_FIELD_LENGTH = 500_000;

export interface HubSyllabus {
  subject_code: string;
  subject_name: string;
}

export interface HubUploadSnapshot {
  state: PaperUploadState;
  progress: number;
  current?: string;
  done?: number;
  total?: number;
  message: string;
  error?: string;
  received: number;
  questions: PaperQuestion[];
  startedAt: number;
}

const snapshots = new Map<string, HubUploadSnapshot>();
const activeRuns = new Map<string, AbortController>();
const subscribers = new Map<string, Set<() => void>>();

function emit(uploadId: string): void {
  subscribers.get(uploadId)?.forEach((listener) => listener());
}

function setSnapshot(uploadId: string, snapshot: HubUploadSnapshot): void {
  snapshots.set(uploadId, snapshot);
  emit(uploadId);
}

export function getHubUploadSnapshot(uploadId: string): HubUploadSnapshot | undefined {
  return snapshots.get(uploadId);
}

export function subscribeHubUpload(uploadId: string, listener: () => void): () => void {
  const listeners = subscribers.get(uploadId) ?? new Set<() => void>();
  listeners.add(listener);
  subscribers.set(uploadId, listeners);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) subscribers.delete(uploadId);
  };
}

export function isHubUploadActive(uploadId: string): boolean {
  return activeRuns.has(uploadId);
}

export function stopHubUpload(uploadId: string): void {
  activeRuns.get(uploadId)?.abort(new DOMException("Classification stopped by the student.", "AbortError"));
}

async function authenticatedFetch(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Sign in again before using paper classification.");
  return fetch(`${SUPABASE_URL}/functions/v1/paper-practice-ai`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });
}

async function responseMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  if (response.status === 401) return "Sign in again before using paper classification.";
  if (response.status === 503) return "The Hub connection is not configured or is temporarily unavailable.";
  return `Paper classification could not start (HTTP ${response.status}).`;
}

export async function testHubConnection(): Promise<HubSyllabus[]> {
  const response = await authenticatedFetch({ action: "hub-syllabi" });
  if (!response.ok) throw new Error(await responseMessage(response));
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null || !("result" in body)
    || typeof body.result !== "object" || body.result === null
    || !("subjects" in body.result) || !Array.isArray(body.result.subjects)) {
    throw new Error("The Hub returned an invalid syllabus list.");
  }
  const subjects = body.result.subjects.filter((subject): subject is HubSyllabus =>
    typeof subject === "object" && subject !== null
    && "subject_code" in subject && "subject_name" in subject
    && typeof subject.subject_code === "string"
    && typeof subject.subject_name === "string",
  );
  if (!subjects.length) throw new Error("The Hub did not return any supported subjects.");
  return subjects;
}

async function savePaperState(paper: Paper): Promise<void> {
  await saveLocal(paper);
  const { data, error } = await supabase
    .from("shared_papers")
    .update({
      questions: paper.questions as unknown as Json,
      hub_subject_code: paper.hubSubjectCode ?? null,
      hub_attempt_id: paper.hubAttemptId ?? null,
      upload_state: paper.uploadState ?? null,
      upload_progress: paper.uploadProgress ?? null,
      upload_current: paper.uploadCurrent ?? null,
      upload_error: paper.uploadError ?? null,
      upload_started_at: paper.uploadStartedAt ?? null,
    })
    .eq("id", paper.id)
    .eq("owner_id", paper.ownerId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Could not save your classification progress.");
  if (!data) throw new Error("This paper is no longer available in your account.");
}

export async function markHubUploadInterrupted(paper: Paper): Promise<Paper> {
  if (paper.uploadState !== "processing" || isHubUploadActive(paper.id)) return paper;
  const interrupted: Paper = {
    ...paper,
    uploadState: "interrupted",
    uploadError: "Classification stopped before completion. Your saved questions are preserved; select Retry classification to start a new attempt.",
  };
  if (paper.synced) await savePaperState(interrupted);
  else await saveLocal(interrupted);
  return interrupted;
}

export async function startHubClassification(options: {
  paper: Paper;
  subject: HubSyllabus;
  paperText: string;
  markSchemeText: string;
  sourceText?: string;
}): Promise<Paper> {
  const { paper: initialPaper, subject, paperText, markSchemeText, sourceText } = options;
  if (activeRuns.has(initialPaper.id)) throw new Error("Classification is already active for this paper.");
  if (!paperText.trim() || !markSchemeText.trim()) {
    throw new Error("Readable question-paper and mark-scheme text are both required.");
  }
  for (const [label, value] of [
    ["Question paper", paperText],
    ["Mark scheme", markSchemeText],
    ...(sourceText === undefined ? [] : [["Reading insert", sourceText] as const]),
  ] as const) {
    if (value.length > MAX_FIELD_LENGTH) {
      throw new Error(`${label} text is ${value.length.toLocaleString()} characters. The Hub limit is 500,000 characters; this file cannot be sent without truncating it.`);
    }
  }
  if (!initialPaper.paperPdfName) throw new Error("The original question-paper filename is missing.");

  const controller = new AbortController();
  activeRuns.set(initialPaper.id, controller);
  const startedAt = Date.now();
  const attemptId = crypto.randomUUID();
  let streamState = createHubStreamState(initialPaper.questions, subject.subject_code);
  let paper: Paper = {
    ...initialPaper,
    subject: subject.subject_code,
    hubSubjectCode: subject.subject_code,
    hubSubjectName: subject.subject_name,
    hubAttemptId: attemptId,
    uploadState: "preparing",
    uploadProgress: 0,
    uploadCurrent: undefined,
    uploadError: undefined,
    uploadStartedAt: new Date(startedAt).toISOString(),
  };
  const persist = async (
    state: PaperUploadState,
    errorMessage: string | undefined = streamState.error,
    current?: string,
  ) => {
    paper = {
      ...paper,
      uploadState: state,
      uploadProgress: streamState.progress,
      uploadCurrent: current,
      uploadError: errorMessage,
      questions: streamState.questions,
    };
    await savePaperState(paper);
    setSnapshot(paper.id, {
      state,
      progress: streamState.progress,
      current,
      done: streamState.done,
      total: streamState.total,
      message: streamState.message,
      error: errorMessage,
      received: streamState.questions.filter((question) =>
        question.hubQuestionId && question.hubSubjectCode === subject.subject_code,
      ).length,
      questions: streamState.questions,
      startedAt,
    });
  };

  try {
    await persist("preparing");
    const response = await authenticatedFetch({
      action: "hub-classify",
      uploadId: paper.id,
      attemptId,
      subject: subject.subject_code,
      paperText,
      markSchemeText,
      paperPdfName: paper.paperPdfName,
      ...(sourceText?.trim() ? { sourceText } : {}),
    }, controller.signal);
    if (!response.ok) {
      const failure = await responseMessage(response);
      streamState = { ...streamState, error: failure, message: failure };
      const state = paper.questions.some((question) =>
        question.hubQuestionId && question.hubSubjectCode === subject.subject_code,
      ) ? "partial" : "failed";
      await persist(state, failure);
      return paper;
    }
    if (!response.body) {
      const failure = "The Hub response did not include a readable stream.";
      streamState = { ...streamState, error: failure, message: failure };
      await persist("failed", failure);
      return paper;
    }

    streamState = { ...streamState, message: "Connected to the Hub. Waiting for classification updates." };
    await persist("processing");
    await readHubNdjson(response.body, async (event) => {
      streamState = applyHubStreamEvent(streamState, event, paper.id);
      if (event.type === "log") {
        setSnapshot(paper.id, {
          state: "processing", progress: streamState.progress, current: paper.uploadCurrent,
          done: streamState.done, total: streamState.total, message: streamState.message,
          error: streamState.error, received: streamState.questions.filter((question) =>
            question.hubQuestionId && question.hubSubjectCode === subject.subject_code,
          ).length,
          questions: streamState.questions, startedAt,
        });
        return;
      }
      if (event.type === "progress") {
        await persist("processing", undefined, streamState.current);
        return;
      }
      if (event.type === "question") {
        await persist("processing", streamState.error, streamState.current);
        return;
      }
      if (event.type === "error") {
        await persist("processing", streamState.error, streamState.current);
      }
    });

    const result = finishHubStream(streamState);
    streamState = { ...streamState, progress: result.progress, message: result.message };
    await persist(result.state, result.error);
    return paper;
  } catch (error) {
    if (streamState.finished) {
      const result = finishHubStream(streamState);
      streamState = { ...streamState, progress: result.progress, message: result.message };
      await persist(result.state, result.error);
      return paper;
    }
    if (controller.signal.aborted) {
      const interrupted = "Classification was stopped. Questions already received are saved; select Retry classification to make a new attempt.";
      await persist("interrupted", interrupted);
      return paper;
    }
    const message = error instanceof Error ? error.message : "The Hub classification stream failed.";
    const state: PaperUploadState = snapshots.get(paper.id)?.state === "processing" || error instanceof TypeError
      ? "interrupted"
      : paper.questions.some((question) =>
        question.hubQuestionId && question.hubSubjectCode === subject.subject_code,
      ) ? "partial" : "failed";
    await persist(state, message);
    return paper;
  } finally {
    activeRuns.delete(initialPaper.id);
  }
}
