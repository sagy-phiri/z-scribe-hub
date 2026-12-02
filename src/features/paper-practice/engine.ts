import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { gradeSchema, type Grade, type PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';
import { PaperServiceError, type ActivityReporter } from './activity';

const API_BASE_URL = 'https://zscribe-s.lovable.app';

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

function apiKey(): string {
  const key = import.meta.env.VITE_PAPER_PRACTICE_API_KEY?.trim();
  if (!key) throw new Error('The live catalogue API connection is not configured. Your uploaded papers can still be practised and marked.');
  return key;
}

async function responseJson(response: Response, requestName: string): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error(`${requestName} returned an invalid JSON response (HTTP ${response.status}).`);
  }
}

async function requestError(response: Response, requestName: string): Promise<Error> {
  const body = await responseJson(response, requestName);
  if (body && typeof body === 'object') {
    const message = 'error' in body && typeof body.error === 'string'
      ? body.error
      : 'message' in body && typeof body.message === 'string' ? body.message : undefined;
    if (message) return new Error(`${requestName} failed (HTTP ${response.status}): ${message}`);
  }
  return new Error(`${requestName} failed (HTTP ${response.status}).`);
}

export function compactQuestionForClassification(question: PaperQuestion) {
  return {
    id: question.id,
    text: cleanQuestionText(question.text).slice(0, 500),
    marks: question.marks,
    markScheme: question.markScheme.slice(0, 500),
  };
}

export async function fetchLiveQuestions(signal?: AbortSignal): Promise<LivePracticeQuestion[]> {
  const response = await fetch(`${API_BASE_URL}/api/public/v1/questions`, {
    method: 'GET',
    headers: { 'x-api-key': apiKey() },
    signal,
  });
  if (!response.ok) throw await requestError(response, 'Loading live questions');
  const payload = await responseJson(response, 'Loading live questions');
  const parsed = liveQuestionsSchema.safeParse(payload);
  if (!parsed.success) throw new Error('The live questions API returned data in an unexpected format.');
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
  const response = await fetch(`${API_BASE_URL}/api/public/v1/mark`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey() },
    body: JSON.stringify({ paperId, questionNumber, studentAnswer }),
  });
  if (!response.ok) throw await requestError(response, 'Marking answer');
  const payload = await responseJson(response, 'Marking answer');
  const parsed = markResultSchema.safeParse(payload);
  if (!parsed.success) throw new Error('The marking API returned a score or feedback in an unexpected format.');
  return {
    awarded: parsed.data.marksAwarded,
    maximum: parsed.data.totalMarks,
    credited: parsed.data.pointsMatched,
    missing: parsed.data.pointsMissed,
    feedback: [parsed.data.verdict, parsed.data.suggestedImprovement].filter(Boolean).join('\n\n'),
  };
}
