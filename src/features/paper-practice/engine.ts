import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import type { Grade, PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';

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
  if (!key) throw new Error('The live Paper Practice API key is not configured. Set VITE_PAPER_PRACTICE_API_KEY and rebuild the app.');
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

export async function runEngine(action: 'classify', subject: string, questions: PaperQuestion[]): Promise<unknown> {
  const compact = questions.map(compactQuestionForClassification);
  const { data, error } = await supabase.functions.invoke('paper-practice-ai', { body: { action, subject, questions: compact } });
  if (error) {
    if (error.context instanceof Response) {
      const body = await error.context.json().catch(() => null);
      if (typeof body?.error === 'string') {
        const status = Number.isInteger(body.status) ? body.status : error.context.status;
        const cloudflareErrors = Array.isArray(body.errors) ? JSON.stringify(body.errors) : '';
        const detail = cloudflareErrors || (typeof body.responseBody === 'string' ? body.responseBody : '');
        throw new Error(`${body.error} (HTTP ${status})${body.model ? ` · ${body.model}` : ''}${detail ? `: ${detail}` : ''}`);
      }
      if (error.context.status === 546 || body?.code === 'WORKER_RESOURCE_LIMIT') {
        throw new Error('PaperPractice AI temporarily ran out of resources. Your paper and answers are saved; retry sorting shortly.');
      }
    }
    throw new Error('AI could not connect. Your paper and answer are preserved.');
  }
  if (data?.error) throw new Error(data.error);
  return data?.result;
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
