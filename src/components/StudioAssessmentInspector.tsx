import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { ExamPaper } from '@/components/ExamAuthoring';
import StudentText from '@/components/StudentText';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useExaminerLiveRefresh } from '@/hooks/useExaminerLiveRefresh';

export default function StudioAssessmentInspector({ id, stage, onClose }: { id:string; stage:number; onClose:()=>void }) {
  const [a,setA]=useState<Tables<'assessment_objects'>|null>(null);
  const [parts,setParts]=useState<Tables<'assessment_questions'>[]>([]);
  const [error,setError]=useState('');
  const load=async()=>{ const [r,q]=await Promise.all([supabase.from('assessment_objects').select('*').eq('id',id).single(),supabase.from('assessment_questions').select('*').eq('assessment_id',id).order('order_index')]); if(r.error||q.error){setError(r.error?.message||q.error?.message||'Could not load assessment');return;}setA(r.data);setParts(q.data??[]);setError(''); };
  useEffect(()=>{void load();},[id]);
  useExaminerLiveRefresh(load);
  if(error)return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if(!a)return <p className="text-sm text-muted-foreground">Loading assessment audit…</p>;
  return <section className="space-y-5 border-b py-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase text-accent-ink">Autonomous assessment audit</p><h2 className="text-lg font-semibold">{a.title||a.subtopic}</h2></div><Button variant="outline" size="sm" onClick={onClose}>Return to authored questions</Button></div><div className="flex flex-wrap gap-2"><Badge variant="outline">{a.status}</Badge><Badge variant="outline">{a.total_marks} marks</Badge><Badge variant="outline">{a.generated_by_model||'Model not recorded'}</Badge></div>
  {stage===1&&<div className="text-sm"><p>{a.topic} / {a.subtopic}</p><p className="mt-2 text-xs text-muted-foreground">Stored objective: {a.content_point_id} · Blueprint: {a.blueprint_id||'Not recorded'}. Official 0580/0178 outcome mapping is unverified.</p></div>}
  {(stage===2||stage===6)&&<ExamPaper question={{id:a.id,subject:a.subject,topic:a.topic||'',subtopic:a.subtopic||'',question_stem:a.scenario,question_parts:parts.map(q=>({label:q.part_label,question_text:q.question_text,marks:q.marks})),marks:a.total_marks,image_url:a.figure_image_url||undefined}}/>}
  {stage===3&&parts.map(q=><section key={q.id} className="space-y-3 border-t pt-4"><p className="text-sm font-semibold">({q.part_label}) · {q.marks} marks · {q.assessment_objective}</p><StudentText>{q.model_answer}</StudentText><pre className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify(q.mark_scheme,null,2)}</pre></section>)}
  {stage===4&&<><StudentText>{a.examiner_notes||'No independent human vetting evidence stored for this assessment.'}</StudentText><Badge variant="outline">Independent review not confirmed</Badge></>}
  {stage===5&&<><Badge variant="outline">Stored automated QA: {a.qa_score??'not run'}</Badge><pre className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify(a.qa_summary,null,2)}</pre><p className="text-xs text-muted-foreground">AI QA is not an independent symbolic proof.</p></>}
  {stage===6&&parts.map(q=><section key={q.id} className="border-t pt-4"><h3 className="mb-2 text-sm font-semibold">Model response ({q.part_label})</h3><StudentText>{q.model_answer}</StudentText></section>)}
  <p className="text-[10px] text-muted-foreground">Read-only assessment-engine record. Existing authored-question save and publish controls remain separate.</p></section>;
}