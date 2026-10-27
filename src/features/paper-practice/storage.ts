import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import type { Paper } from './model';
import { sanitizePaperFigures } from './figureValidation';
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('zscribe-paper-practice', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('papers', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(new Error('Local paper storage is unavailable. Check your browser storage settings.'));
  });
}
async function transaction<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('papers', mode); const req = action(tx.objectStore('papers'));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(new Error('Could not save your paper locally. Browser storage may be full.')); };
  });
}
export const saveLocal = async (paper: Paper) => { const safe = await sanitizePaperFigures(paper); return transaction('readwrite', s => s.put(safe)); };
export const deleteLocal = (id: string) => transaction('readwrite', s => s.delete(id));
export async function listLocal(ownerId: string) {
  const papers = (await transaction<Paper[]>('readonly', s => s.getAll())).filter(p => p.ownerId === ownerId);
  return Promise.all(papers.map(async p => { const safe = await sanitizePaperFigures(p); await transaction('readwrite', s => s.put(safe)); return safe; }));
}
export async function cloudPapers(ownerId: string, shared = false): Promise<Paper[]> {
  let q = supabase.from('shared_papers').select('*').order('created_at', { ascending: false }).limit(100);
  q = shared ? q.eq('is_shared', true) : q.eq('owner_id', ownerId);
  const { data, error } = await q; if (error) throw error;
  const papers: Paper[] = (data ?? []).map(p => ({ id: p.id, ownerId: p.owner_id, title: p.title, subject: p.subject, createdAt: p.created_at,
    questions: Array.isArray(p.questions) ? p.questions as unknown as Paper['questions'] : [],
    questionFile: p.question_file ?? undefined, schemeFile: p.scheme_file ?? undefined, isShared: p.is_shared, synced: true }));
  return Promise.all(papers.map(async p => {
    const safe = await sanitizePaperFigures(p);
    if (p.ownerId === ownerId && JSON.stringify(p.questions) !== JSON.stringify(safe.questions)) {
      const { error } = await supabase.from('shared_papers').update({ questions: safe.questions as unknown as Json }).eq('id', p.id).eq('owner_id', ownerId);
      if (error) throw error;
    }
    return safe;
  }));
}
export async function syncPaper(p: Paper, shared: boolean): Promise<Paper> {
  p = await sanitizePaperFigures(p);
  // First save privately; publish only after both original PDFs are safely uploaded.
  const { error } = await supabase.from('shared_papers').upsert({ id: p.id, owner_id: p.ownerId, title: p.title, subject: p.subject,
    questions: p.questions as unknown as Json, is_shared: false });
  if (error) throw error;
  let questionFile = p.questionFile; let schemeFile = p.schemeFile;
  for (const [kind, blob] of [['questions', p.questionPdf], ['scheme', p.schemePdf]] as const) {
    if (!blob) continue;
    const path = `${p.ownerId}/${p.id}/${kind}.pdf`;
    const { error: uploadError } = await supabase.storage.from('paper-practice').upload(path, blob, { contentType: 'application/pdf', upsert: false });
    if (uploadError && !/already exists|duplicate/i.test(uploadError.message)) throw uploadError;
    if (kind === 'questions') questionFile = path; else schemeFile = path;
  }
  const { error: updateError } = await supabase.from('shared_papers').update({ question_file: questionFile, scheme_file: schemeFile, is_shared: shared }).eq('id', p.id);
  if (updateError) throw updateError;
  const updated = { ...p, questionFile, schemeFile, isShared: shared, synced: true }; await saveLocal(updated); return updated;
}
export async function removePaper(p: Paper) {
  if (p.synced) {
    const paths = [p.questionFile, p.schemeFile].filter((v): v is string => !!v);
    if (paths.length) { const { error } = await supabase.storage.from('paper-practice').remove(paths); if (error) throw error; }
    const { error } = await supabase.from('shared_papers').delete().eq('id', p.id); if (error) throw error;
  }
  await deleteLocal(p.id);
}
