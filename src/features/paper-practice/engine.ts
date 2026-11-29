import { supabase } from '@/integrations/supabase/client';
import type { PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';

export function compactQuestionForClassification(question: PaperQuestion) {
  return {
    id: question.id,
    text: cleanQuestionText(question.text).slice(0, 500),
    marks: question.marks,
    markScheme: question.markScheme.slice(0, 500),
  };
}

export async function runEngine(action: 'classify' | 'mark', subject: string, questions: PaperQuestion[], answer = ''): Promise<unknown> {
  const compact = action === 'classify'
    ? questions.map(compactQuestionForClassification)
    : questions.map(q => ({
      id: q.id,
      text: cleanQuestionText(q.text),
      marks: q.marks,
      markScheme: q.markScheme,
      modelAnswer: q.modelAnswer,
    }));
  const { data, error } = await supabase.functions.invoke('paper-practice-ai', { body: { action, subject,
    questions: action === 'classify' ? compact : undefined,
    question: action === 'mark' ? compact[0] : undefined, answer: action === 'mark' ? answer : undefined } });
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
        throw new Error('Cloudflare Workers AI temporarily ran out of resources. Your paper and answers are saved; retry sorting shortly.');
      }
    }
    throw new Error('AI could not connect. Your paper and answer are preserved.');
  }
  if (data?.error) throw new Error(data.error);
  return data?.result;
}
