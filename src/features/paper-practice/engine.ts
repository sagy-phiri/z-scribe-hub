import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { gradeSchema, type Grade, type PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';
import { reportActivity, setLiveConnectionStatus } from './ActivityReporter';
import { PaperServiceError, type ActivityReporter } from './activity';

const API_BASE_URL = 'https://zscribe-s.lovable.app';
const API_KEY_STORAGE = 'zscribe_paper_practice_api_key';

const liveQuestionSchema = z.object({
  paperId: z.union([z.string().min(1), z.number().int().transform(String)]),
  questionNumber: z.union([z.string().min(1), z.number().int().transform(String)]),
  text: z.string().optional(),
  questionText: z.string().optional(),
  marks: z.number().int().nonnegative().optional(),
  maxMarks: z.number().int().nonnegative().optional(),
  diagramUrl: z.string().nullable().optional(),
  topicCode: z.string().nullable().optional(),
  subtopicCode: z.string().nullable().optional(),
  subject: z.object({ code: z.string(), title: z.string() }).optional(),
}).transform(question => ({
  ...question,
  text: question.questionText ?? question.text ?? '',
  marks: question.maxMarks ?? question.marks ?? 0,
}));

const liveQuestionsSchema = z.union([
  z.array(liveQuestionSchema),
  z.object({ questions: z.array(liveQuestionSchema) }).transform(value => value.questions),
]);

const markResultSchema = z.object({
  marksAwarded: z.number().int().nonnegative(),
  totalMarks: z.number().int().positive(),
  verdict: z.string(),
  pointsMatched: z.array(z.string()),
  pointsMissed: z.array(z.string()),
  suggestedImprovement: z.string(),
}).refine(result => result.marksAwarded <= result.totalMarks, 'The marking API returned more marks than the question total.');

export type LivePracticeQuestion = z.infer<typeof liveQuestionSchema>;

function storedApiKey(): string {
  try {
    return typeof localStorage === 'undefined' ? '' : localStorage.getItem(API_KEY_STORAGE)?.trim() ?? '';
  } catch (error) {
    reportActivity({
      kind: 'error',
      requestId: requestId(),
      method: 'STORAGE',
      endpoint: 'localStorage',
      summary: 'Browser storage is unavailable, so the saved Paper Practice API key cannot be read.',
    });
    throw Object.assign(new Error('Browser storage is unavailable, so the saved Paper Practice API key cannot be read.'), { cause: error });
  }
}

export function getPaperPracticeApiKey(): string {
  return import.meta.env.VITE_PAPER_PRACTICE_API_KEY?.trim() || storedApiKey();
}

export function setPaperPracticeApiKey(key: string): void {
  try {
    if (typeof localStorage === 'undefined') throw new Error('Browser storage is unavailable.');
    const trimmed = key.trim();
    if (trimmed) localStorage.setItem(API_KEY_STORAGE, trimmed);
    else localStorage.removeItem(API_KEY_STORAGE);
  } catch (error) {
    if (error instanceof Error && error.message === 'Browser storage is unavailable.') throw error;
    reportActivity({
      kind: 'error',
      requestId: requestId(),
      method: 'STORAGE',
      endpoint: 'localStorage',
      summary: 'Could not save the Paper Practice API key in browser storage.',
    });
    throw new Error('Could not save the Paper Practice API key in browser storage.');
  }
}

export function hasCustomApiKey(): boolean {
  if (import.meta.env.VITE_PAPER_PRACTICE_API_KEY?.trim()) return true;
  try {
    return !!storedApiKey();
  } catch {
    return false;
  }
}

function requestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function summarizePayload(payload: unknown, endpoint: string): string {
  if (endpoint.endsWith('/questions')) {
    const questions = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && 'questions' in payload && Array.isArray(payload.questions)
        ? payload.questions
        : undefined;
    return questions ? `Received ${questions.length} catalogue question(s)` : 'Question catalogue response received';
  }
  if (payload && typeof payload === 'object') {
    const result = payload as Record<string, unknown>;
    if (typeof result.marksAwarded === 'number' && typeof result.totalMarks === 'number') {
      return `Score ${result.marksAwarded}/${result.totalMarks}; ${Array.isArray(result.pointsMatched) ? result.pointsMatched.length : 0} matched, ${Array.isArray(result.pointsMissed) ? result.pointsMissed.length : 0} missed`;
    }
    if (typeof result.error === 'string') return result.error.slice(0, 180);
    if (typeof result.message === 'string') return result.message.slice(0, 180);
  }
  return 'Response received';
}

async function requestApi(method: 'GET' | 'POST', endpoint: string, body?: unknown, signal?: AbortSignal): Promise<unknown> {
  const id = requestId();
  const startedAt = Date.now();
  const payloadSummary = endpoint.endsWith('/mark') && body && typeof body === 'object'
    ? (() => {
      const request = body as Record<string, unknown>;
      return `paper ${String(request.paperId)}, question ${String(request.questionNumber)}, answer ${String(request.studentAnswer ?? '').length} character(s)`;
    })()
    : 'Live question catalogue';
  let key: string;
  try {
    key = getPaperPracticeApiKey();
    if (!key) throw new Error('The live API key is not configured. Set VITE_PAPER_PRACTICE_API_KEY or add a key in the inspector.');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The live API key could not be read.';
    reportActivity({ kind: 'error', requestId: id, method, endpoint, summary: message });
    setLiveConnectionStatus({ state: 'error', message });
    throw error;
  }
  reportActivity({ kind: 'pending', requestId: id, method, endpoint, summary: `Request sent: ${payloadSummary}` });

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers: {
        'x-api-key': key,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal ? { signal } : {}),
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const latencyMs = Date.now() - startedAt;
    const responseSummary = summarizePayload(payload, endpoint);
    reportActivity({
      kind: response && response.ok ? 'success' : 'error',
      requestId: id,
      method,
      endpoint,
      status: response.status,
      latencyMs,
      summary: responseSummary,
    });
    setLiveConnectionStatus(response.ok
      ? { state: 'connected', status: response.status, message: `Connected to zscribe-s (HTTP ${response.status})` }
      : { state: 'error', status: response.status, message: `Error / Disconnected (HTTP ${response.status})` });
    if (!response.ok) {
      const detail = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? `: ${payload.error}`
        : payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
          ? `: ${payload.message}` : '';
      throw new Error(`${endpoint.endsWith('/questions') ? 'Loading live questions' : 'Marking answer'} failed (HTTP ${response.status})${detail}`);
    }
    if (payload === undefined) throw new Error(`${endpoint.endsWith('/questions') ? 'Loading live questions' : 'Marking answer'} returned invalid JSON (HTTP ${response.status}).`);
    return payload;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The live API request failed.';
    if (!(error instanceof Error && /\(HTTP \d+\)/.test(error.message))) {
      const latencyMs = Date.now() - startedAt;
      reportActivity({ kind: 'error', requestId: id, method, endpoint, latencyMs, summary: message });
      setLiveConnectionStatus({ state: 'error', message: 'Error / Disconnected' });
    }
    throw error;
  }
}

export function compactQuestionForClassification(question: PaperQuestion) {
  return {
    id: question.id,
    number: question.number,
    page: question.page,
    text: cleanQuestionText(question.text).slice(0, 24_000),
    marks: question.marks,
    markScheme: question.markScheme.slice(0, 18_000),
  };
}

export async function fetchLiveQuestions(signal?: AbortSignal): Promise<LivePracticeQuestion[]> {
  const payload = await requestApi('GET', '/api/public/v1/questions', undefined, signal);
  const parsed = liveQuestionsSchema.safeParse(payload);
  if (!parsed.success) {
    reportActivity({ kind: 'error', requestId: requestId(), method: 'GET', endpoint: '/api/public/v1/questions', status: 200, summary: 'The live questions API returned data in an unexpected format.' });
    throw new Error('The live questions API returned data in an unexpected format.');
  }
  return parsed.data;
}

async function invokePaperService(body: Record<string, unknown>, report?: ActivityReporter): Promise<unknown> {
  const requestId = crypto.randomUUID();
  const started = Date.now();
  report?.({ kind: 'pending', message: body.action === 'classify' ? 'Sorting request sent. Waiting for the syllabus API.' : 'Answer sent for marking against this paper’s mark scheme.', requestId });
  try {
  const { data, error } = await supabase.functions.invoke('paper-practice-ai', { body: { ...body, requestId }, signal: AbortSignal.timeout(85000) });
  if (error) {
    if (error.context instanceof Response) {
      const body = await error.context.json().catch(() => null);
      if (error.context.status === 546 || body?.code === 'WORKER_RESOURCE_LIMIT') {
        throw new PaperServiceError('The sorting service ran out of resources before returning a result. Your paper is saved.', 546, requestId);
      }
      if (typeof body?.error === 'string') {
        throw new PaperServiceError(body.error, error.context.status, requestId);
      }
      throw new PaperServiceError('The paper service could not complete this request. Your paper and answer are preserved.', error.context.status, requestId);
    }
    throw new PaperServiceError('The paper service could not be reached or timed out. Your paper and answer are preserved.', undefined, requestId);
  }
  if (data?.error) throw new PaperServiceError(data.error, undefined, requestId);
  if (!data?.result) throw new PaperServiceError('The paper service returned no result.', 502, requestId);
  report?.({ kind: 'success', message: `API response received in ${((Date.now() - started) / 1000).toFixed(1)}s. Checking the result.`, requestId });
  return data?.result;
  } catch (error) {
    report?.({ kind: 'error', message: `${error instanceof Error ? error.message : 'Paper request failed.'}${error instanceof PaperServiceError && error.status ? ` (HTTP ${error.status})` : ''}`, requestId });
    throw error;
  }
}

export async function runEngine(action: 'classify', subject: string, questions: PaperQuestion[], report?: ActivityReporter): Promise<unknown> {
  return invokePaperService({ action, subject, questions: questions.map(compactQuestionForClassification) }, report);
}

export async function markUploadedAnswer(subject: string, question: PaperQuestion, answer: string, report?: ActivityReporter): Promise<Grade> {
  const result = gradeSchema.parse(await invokePaperService({ action: 'mark', subject,
    question: { id: question.id, text: question.text, marks: question.marks, markScheme: question.markScheme }, answer }, report));
  if (result.maximum !== question.marks || result.awarded > question.marks) throw new Error('The marking service returned an inconsistent score. Your answer is preserved.');
  return result;
}

export async function markAnswer(paperId: string, questionNumber: string, studentAnswer: string): Promise<Grade> {
  const payload = await requestApi('POST', '/api/public/v1/mark', { paperId, questionNumber, studentAnswer });
  const parsed = markResultSchema.safeParse(payload);
  if (!parsed.success) {
    reportActivity({ kind: 'error', requestId: requestId(), method: 'POST', endpoint: '/api/public/v1/mark', status: 200, summary: 'The marking API returned a score or feedback in an unexpected format.' });
    throw new Error('The marking API returned a score or feedback in an unexpected format.');
  }
  return {
    awarded: parsed.data.marksAwarded,
    maximum: parsed.data.totalMarks,
    credited: parsed.data.pointsMatched,
    missing: parsed.data.pointsMissed,
    feedback: [parsed.data.verdict, parsed.data.suggestedImprovement].filter(Boolean).join('\n\n'),
  };
}
