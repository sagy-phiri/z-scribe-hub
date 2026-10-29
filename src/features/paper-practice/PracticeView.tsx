import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles, ExternalLink, Image as ImageIcon, SkipForward, Award } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PracticePartCard, PracticeScenario, type PracticePartResult } from '@/components/PracticePartCard';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import StudentText from '@/components/StudentText';
import { gradeSchema, moleculeClassification, type Grade, type Paper, type PaperQuestion } from './model';
import { questionContent, questionStep } from './presentation';
import FigureViewer from './FigureViewer';
import { figureSource, verifyFigure } from './figureValidation';
import { runEngine } from './engine';
import { supabase } from '@/integrations/supabase/client';
export default function PracticeView({ papers, subject }: { papers: Paper[]; subject: string }) {
  const [topic, setTopic] = useState('all'); const [subtopic, setSubtopic] = useState('all'); const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({}); const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [figures, setFigures] = useState<Record<string, string>>({});
  const drawFigure = async (q: PaperQuestion) => {
    setBusy(true); setError('');
    try {
      const { data, error } = await supabase.functions.invoke('generate-diagram', { body: { paperFigure: { text: q.text, subject } } });
      if (error || !data?.imageUrl) throw new Error(data?.error || 'The figure could not be generated. The original PDF is still available.');
      setFigures(previous => ({ ...previous, [q.id]: data.imageUrl }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not draw this figure.'); } finally { setBusy(false); }
  };
  const all = useMemo(() => papers.filter(p => p.subject === subject).flatMap(p => p.questions.map(q => ({ ...q, ...moleculeClassification(subject, q.text), paper: p }))), [papers, subject]);
  const topics = [...new Set(all.map(q => q.topic || 'Unsorted'))];
  const subtopics = [...new Set(all.filter(q => topic === 'all' || (q.topic || 'Unsorted') === topic).map(q => q.subtopic || 'Unsorted'))];
  const filtered = all.filter(q => (topic === 'all' || (q.topic || 'Unsorted') === topic) && (subtopic === 'all' || (q.subtopic || 'Unsorted') === subtopic));
  const active = filtered[Math.min(index, Math.max(0, filtered.length - 1))]; const grade = active ? grades[active.id] : undefined;
  const imageSource = active ? figures[active.id] || figureSource(active) : undefined;
  const [verifiedSource, setVerifiedSource] = useState<string>();
  useEffect(() => {
    let cancelled = false; setVerifiedSource(undefined);
    void verifyFigure(imageSource).then(valid => { if (!cancelled && valid) setVerifiedSource(imageSource); });
    return () => { cancelled = true; };
  }, [imageSource]);
  const content = active ? questionContent(active.figure ? active.text.split('\n').filter(line => !/^\s*(?:[A-Z]|Fig(?:ure)?\.?\s*\d+(?:\.\d+)?)\s*$/.test(line)).join('\n') : active.text, active.number) : undefined;
  useEffect(() => { setTopic('all'); setSubtopic('all'); setIndex(0); setError(''); }, [subject]);
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="slider"]');
      const blocked = busy || !!document.querySelector('[role="dialog"], [role="alertdialog"], [data-state="open"][role="listbox"]');
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const next = questionStep(event.key, index, filtered.length, editing, blocked);
      if (!editing && !blocked && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setIndex(next); setError(''); }
    };
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [busy, index, filtered.length]);
  const mark = async (q: PaperQuestion) => {
    setBusy(true); setError('');
    try { const result = gradeSchema.parse(await runEngine('mark', subject, [q], answers[q.id] ?? ''));
      if (result.maximum !== q.marks || result.awarded > q.marks) throw new Error('AI returned an inconsistent score. Please try again; your answer is preserved.');
      setGrades(g => ({ ...g, [q.id]: result }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Marking failed. Your answer is preserved.'); } finally { setBusy(false); }
  };
  const original = async () => { if (!active) return; setError('');
    try { let url: string;
      if (active.paper.questionPdf) { url = URL.createObjectURL(active.paper.questionPdf); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
      if (!active.paper.questionFile) throw new Error('The original PDF is only available on the device where it was uploaded.');
      const { data, error } = await supabase.storage.from('paper-practice').createSignedUrl(active.paper.questionFile, 60); if (error) throw error; url = data.signedUrl; window.open(url, '_blank', 'noopener');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open PDF.'); }
  };
  return <div className="mx-auto max-w-4xl space-y-6"><div className="grid gap-4 border-b border-border pb-5 sm:grid-cols-2">
    <div className="space-y-2"><Label>Topic</Label><Select value={topic} onValueChange={v => { setTopic(v); setSubtopic('all'); setIndex(0); setError(''); }} disabled={busy}><SelectTrigger aria-label="Practice topic"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All topics</SelectItem>{topics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-2"><Label>Subtopic</Label><Select value={subtopic} onValueChange={v => { setSubtopic(v); setIndex(0); setError(''); }} disabled={busy}><SelectTrigger aria-label="Practice subtopic"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All subtopics</SelectItem>{subtopics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
  </div>
  {!active ? <div className="py-14 text-center"><p className="font-medium">No questions in this selection yet</p><p className="mt-2 text-sm text-muted-foreground">Upload a paper pair or choose a paper from the library.</p></div> : <section className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="sm" disabled={busy || index === 0} onClick={() => { setIndex(i => i - 1); setError(''); }} className="gap-1"><ChevronLeft className="h-4 w-4" />Previous</Button>
      <Button variant="ghost" size="sm" disabled={busy || index >= filtered.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }} className="gap-1 text-muted-foreground">Skip<SkipForward className="h-4 w-4" /></Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0"><Badge className="rounded-full bg-primary/15 text-primary text-[11px] mb-1">Question {Math.min(index + 1, filtered.length)}/{filtered.length}</Badge><h4 className="font-heading font-bold text-card-foreground text-sm break-words">{active.subtopic || 'Past-paper question'}</h4></div>
      <div className="flex flex-wrap gap-1.5"><Badge variant="outline" className="text-[11px]">{active.marks ? `${active.marks} marks` : 'Marks unknown'}</Badge><Badge variant="secondary" className="text-[11px]">Page {active.page}</Badge></div>
    </div>
    <p className="text-xs text-muted-foreground break-words">{active.paper.title}{active.contentPoint ? ` · ${active.contentPoint}` : ''}</p>
    {content?.context && <PracticeScenario>{content.context}</PracticeScenario>}
    {active.figure && !active.image && !figures[active.id] && <Button variant="outline" disabled={busy} onClick={() => drawFigure(active)}><Sparkles className="mr-2 h-4 w-4" />Reconstruct missing figure</Button>}
    {verifiedSource && verifiedSource === imageSource && <figure className="space-y-3 rounded-lg border border-border p-3 sm:p-4"><figcaption className="flex items-center gap-2 text-sm font-medium uppercase text-muted-foreground"><ImageIcon className="h-4 w-4" />Figure for this question</figcaption>{figures[active.id] && <Badge variant="outline">AI reconstruction · not the original printed figure</Badge>}<FigureViewer key={active.id} src={verifiedSource} alt={`Figure for question ${active.number}, page ${active.page}`} /></figure>}
    <PracticePartCard key={active.id} part={{ id: active.id, part_label: active.number, order_index: index, command_word: '', question_text: content?.prompt ?? '', marks: active.marks, model_answer: active.modelAnswer || null }}
      answer={answers[active.id] ?? ''} maxLength={12000} disabled={busy} onAnswerChange={value => { setAnswers(a => ({ ...a, [active.id]: value })); setGrades(g => { const next = { ...g }; delete next[active.id]; return next; }); }}
      result={grade ? { awarded: grade.awarded, max: grade.maximum, status: grade.awarded === grade.maximum ? 'correct' : grade.awarded > 0 ? 'partial' : 'incorrect', matched: grade.credited, missing: grade.missing, feedback: grade.feedback, modelAnswer: active.modelAnswer || null, mistakes: [] } satisfies PracticePartResult : undefined} />
    {!active.markScheme.trim() && <p className="text-sm text-muted-foreground">No matching mark scheme was found. AI marking is unavailable for this question.</p>}
    {!grade ? <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>{answers[active.id]?.trim() ? 1 : 0}/1 parts answered</span><span>{active.marks} marks total</span></div>
      <Progress value={answers[active.id]?.trim() ? 100 : 0} className="h-1.5" />
      <Button className="w-full gap-2" onClick={() => mark(active)} disabled={busy || !answers[active.id]?.trim() || !active.markScheme.trim() || !active.marks}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}{busy ? 'Marking…' : 'Submit assessment'}</Button>
    </div> : <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center justify-between"><span className="font-heading font-bold text-primary">Overall</span><span className="font-bold text-card-foreground">{grade.awarded}/{grade.maximum} ({Math.round(grade.awarded / grade.maximum * 100)}%)</span></div>
      <Button className="w-full gap-2" disabled={busy || index >= filtered.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }}>Next question<ChevronRight className="h-4 w-4" /></Button>
    </div>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <Accordion type="single" collapsible><AccordionItem value="scheme"><AccordionTrigger>Mark scheme & model answer</AccordionTrigger><AccordionContent className="space-y-4"><StudentText>{active.markScheme || 'No matched mark scheme.'}</StudentText>{active.modelAnswer && <><h4 className="font-semibold">AI model answer</h4><StudentText>{active.modelAnswer}</StudentText></>}</AccordionContent></AccordionItem></Accordion>
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={original}><ExternalLink className="mr-2 h-4 w-4" />Original PDF</Button>
  </section>}</div>;
}
