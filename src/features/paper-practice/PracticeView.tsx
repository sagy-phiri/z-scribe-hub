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
import { groupBySubtopic, questionContent, questionStep } from './presentation';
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
  const groups = useMemo(() => groupBySubtopic(filtered), [filtered]);
  const group = groups[Math.min(index, Math.max(0, groups.length - 1))] ?? [];
  const active = group[0];
  const figureOwner = group.find(q => figures[q.id] || figureSource(q)) ?? active;
  const imageSource = figureOwner ? figures[figureOwner.id] || figureSource(figureOwner) : undefined;
  const contentOf = (q: PaperQuestion) => questionContent(q.figure ? q.text.split('\n').filter(line => !/^\s*(?:[A-Z]|Fig(?:ure)?\.?\s*\d+(?:\.\d+)?)\s*$/.test(line)).join('\n') : q.text, q.number);
  const totalMarks = group.reduce((n, q) => n + q.marks, 0);
  const answered = group.filter(q => answers[q.id]?.trim()).length;
  const graded = group.length > 0 && group.every(q => grades[q.id]);
  const awarded = group.reduce((n, q) => n + (grades[q.id]?.awarded ?? 0), 0);
  const maximum = group.reduce((n, q) => n + (grades[q.id]?.maximum ?? 0), 0);
  const [verifiedSource, setVerifiedSource] = useState<string>();
  useEffect(() => {
    let cancelled = false; setVerifiedSource(undefined);
    void verifyFigure(imageSource).then(valid => { if (!cancelled && valid) setVerifiedSource(imageSource); });
    return () => { cancelled = true; };
  }, [imageSource]);
  const context = active ? contentOf(active).context : '';
  useEffect(() => { setTopic('all'); setSubtopic('all'); setIndex(0); setError(''); }, [subject]);
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="slider"]');
      const blocked = busy || !!document.querySelector('[role="dialog"], [role="alertdialog"], [data-state="open"][role="listbox"]');
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const next = questionStep(event.key, index, groups.length, editing, blocked);
      if (!editing && !blocked && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setIndex(next); setError(''); }
    };
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [busy, index, groups.length]);
  const markGroup = async () => {
    setBusy(true); setError('');
    try { for (const q of group) if (!grades[q.id] && answers[q.id]?.trim() && q.markScheme.trim() && q.marks) await mark(q); } finally { setBusy(false); }
  };
  const mark = async (q: PaperQuestion) => {
    try { const result = gradeSchema.parse(await runEngine('mark', subject, [q], answers[q.id] ?? ''));
      if (result.maximum !== q.marks || result.awarded > q.marks) throw new Error('AI returned an inconsistent score. Please try again; your answer is preserved.');
      setGrades(g => ({ ...g, [q.id]: result }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Marking failed. Your answer is preserved.'); }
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
  {!active ? <div className="py-14 text-center"><p className="font-medium">No questions in this selection yet</p><p className="mt-2 text-sm text-muted-foreground">Upload a paper pair or choose a paper from the library.</p></div> : <section className="space-y-5">
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="sm" disabled={busy || index === 0} onClick={() => { setIndex(i => i - 1); setError(''); }} className="gap-1"><ChevronLeft className="h-4 w-4" />Previous</Button>
      <Button variant="ghost" size="sm" disabled={busy || index >= groups.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }} className="gap-1 text-muted-foreground">Skip<SkipForward className="h-4 w-4" /></Button>
    </div>
    <header className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge className="rounded-full bg-primary/15 text-primary text-[11px]">Question {Math.min(index + 1, groups.length)}/{groups.length}</Badge>
        <div className="flex flex-wrap gap-1.5"><Badge variant="outline" className="text-[11px]">{totalMarks ? `${totalMarks} marks` : 'Marks unknown'}</Badge><Badge variant="secondary" className="text-[11px]">Page {active.page}</Badge></div>
      </div>
      <h4 className="font-heading font-bold text-card-foreground text-base break-words">{active.subtopic || 'Past-paper question'}</h4>
      <p className="text-xs text-muted-foreground break-words">{active.paper.title} · Q{group.map(q => q.number).join(', ')}{active.contentPoint ? ` · ${active.contentPoint}` : ''}</p>
    </header>
    {context && <PracticeScenario>{context}</PracticeScenario>}
    {figureOwner?.figure && !figureOwner.image && !figures[figureOwner.id] && <Button variant="outline" disabled={busy} onClick={() => drawFigure(figureOwner)}><Sparkles className="mr-2 h-4 w-4" />Reconstruct missing figure</Button>}
    {verifiedSource && verifiedSource === imageSource && <figure className="space-y-3 rounded-2xl border border-border p-3 sm:p-4"><figcaption className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><ImageIcon className="h-4 w-4" />Figure for this question</figcaption>{figures[figureOwner.id] && <Badge variant="outline">AI reconstruction · not the original printed figure</Badge>}<FigureViewer key={figureOwner.id} src={verifiedSource} alt={`Figure for question ${figureOwner.number}, page ${figureOwner.page}`} /></figure>}
    <div className="space-y-3">{group.map((q, i) => { const g = grades[q.id]; return <div key={q.id} className="space-y-1.5">
      <PracticePartCard part={{ id: q.id, part_label: q.number, order_index: i, command_word: '', question_text: contentOf(q).prompt, marks: q.marks, model_answer: q.modelAnswer || null }}
        answer={answers[q.id] ?? ''} maxLength={12000} disabled={busy} onAnswerChange={value => { setAnswers(a => ({ ...a, [q.id]: value })); setGrades(gs => { const next = { ...gs }; delete next[q.id]; return next; }); }}
        result={g ? { awarded: g.awarded, max: g.maximum, status: g.awarded === g.maximum ? 'correct' : g.awarded > 0 ? 'partial' : 'incorrect', matched: g.credited, missing: g.missing, feedback: g.feedback, modelAnswer: q.modelAnswer || null, mistakes: [] } satisfies PracticePartResult : undefined} />
      {!q.markScheme.trim() && <p className="px-1 text-xs text-muted-foreground">No matching mark scheme was found for ({q.number}), so AI marking is unavailable for this part.</p>}
    </div>; })}</div>
    {!graded ? <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>{answered}/{group.length} parts answered</span><span>{totalMarks} marks total</span></div>
      <Progress value={group.length ? answered / group.length * 100 : 0} className="h-1.5" />
      <Button className="w-full gap-2" onClick={markGroup} disabled={busy || !group.some(q => answers[q.id]?.trim() && q.markScheme.trim() && q.marks && !grades[q.id])}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}{busy ? 'Marking…' : 'Submit assessment'}</Button>
    </div> : <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center justify-between"><span className="font-heading font-bold text-primary">Overall</span><span className="font-bold text-card-foreground">{awarded}/{maximum} ({maximum ? Math.round(awarded / maximum * 100) : 0}%)</span></div>
      <Button className="w-full gap-2" disabled={busy || index >= groups.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }}>Next question<ChevronRight className="h-4 w-4" /></Button>
    </div>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <Accordion type="single" collapsible><AccordionItem value="scheme"><AccordionTrigger>Mark scheme & model answer</AccordionTrigger><AccordionContent className="space-y-4">{group.map(q => <div key={q.id} className="space-y-2">{group.length > 1 && <h4 className="text-sm font-semibold">({q.number})</h4>}<StudentText>{q.markScheme || 'No matched mark scheme.'}</StudentText>{q.modelAnswer && <><h5 className="text-sm font-semibold">AI model answer</h5><StudentText>{q.modelAnswer}</StudentText></>}</div>)}</AccordionContent></AccordionItem></Accordion>
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={original}><ExternalLink className="mr-2 h-4 w-4" />Original PDF</Button>
  </section>}</div>;
}
