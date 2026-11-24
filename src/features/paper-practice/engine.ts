import { supabase } from '@/integrations/supabase/client';
import { taxonomy, type PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';
export async function runEngine(action: 'classify' | 'mark', subject: string, questions: PaperQuestion[], answer = ''): Promise<unknown> {
  const compact = questions.map(q => ({ id: q.id, text: cleanQuestionText(q.text), marks: q.marks, markScheme: q.markScheme, modelAnswer: q.modelAnswer }));
  const { data, error } = await supabase.functions.invoke('paper-practice-ai', { body: { action, subject,
    taxonomy: JSON.stringify(taxonomy(subject)), questions: action === 'classify' ? compact : undefined,
    question: action === 'mark' ? compact[0] : undefined, answer: action === 'mark' ? answer : undefined } });
  if (error) {
    if (error.context instanceof Response) {
      const body = await error.context.json().catch(() => null);
      if (typeof body?.error === 'string') throw new Error(body.error);
      if (error.context.status === 546 || body?.code === 'WORKER_RESOURCE_LIMIT') {
        throw new Error('Gemini temporarily ran out of resources. Your paper and answers are saved; retry sorting shortly.');
      }
    }
    throw new Error('AI could not connect. Your paper and answer are preserved.');
  }
  if (data?.error) throw new Error(data.error);
  return data?.result;
}
