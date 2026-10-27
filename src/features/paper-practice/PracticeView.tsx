import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles, ExternalLink, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
  {!active ? <div className="py-14 text-center"><p className="font-medium">No questions in this selection yet</p><p className="mt-2 text-sm text-muted-foreground">Upload a paper pair or choose a paper from the library.</p></div> : <section className="space-y-6 bg-background py-2">
    <header className="space-y-4"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Question {Math.min(index + 1, filtered.length)} of {filtered.length}</h2><div className="flex shrink-0 gap-2">
      <Button variant="outline" size="icon" aria-label="Previous question" disabled={busy || index === 0} onClick={() => { setIndex(i => i - 1); setError(''); }}><ChevronLeft className="h-5 w-5" /></Button>
      <Button variant="outline" size="icon" aria-label="Next question" disabled={busy || index >= filtered.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }}><ChevronRight className="h-5 w-5" /></Button>
    </div></div><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="rounded-lg px-3 py-1 text-sm">{active.number}</Badge><Badge variant="outline" className="max-w-full whitespace-normal break-words rounded-lg px-3 py-1 text-sm">{active.paper.title}</Badge><Badge variant="secondary" className="rounded-lg px-3 py-1 text-sm">{active.marks ? `${active.marks} ${active.marks === 1 ? 'mark' : 'marks'}` : 'Marks unknown'}</Badge><Badge variant="outline" className="rounded-lg px-3 py-1 text-sm">Page {active.page}</Badge></div>
      <p className="text-sm leading-6"><span className="text-muted-foreground">Syllabus point: </span><span className="font-medium">{active.contentPoint || active.subtopic || 'Not classified yet'}</span></p>
    </header>
    <div className="rounded-lg bg-secondary/50 px-5 py-4"><StudentText className="text-lg leading-8">{content?.prompt ?? ''}</StudentText></div>
    {content?.context && <Accordion key={`context-${active.id}`} type="single" collapsible><AccordionItem value="context" className="border-border"><AccordionTrigger className="py-3 text-sm text-muted-foreground">Question context & data</AccordionTrigger><AccordionContent><StudentText className="max-w-3xl text-base">{content.context}</StudentText></AccordionContent></AccordionItem></Accordion>}
    {active.figure && !active.image && !figures[active.id] && <Button variant="outline" disabled={busy} onClick={() => drawFigure(active)}><Sparkles className="mr-2 h-4 w-4" />Reconstruct missing figure</Button>}
    {verifiedSource && verifiedSource === imageSource && <figure className="space-y-3 rounded-lg border border-border p-3 sm:p-4"><figcaption className="flex items-center gap-2 text-sm font-medium uppercase text-muted-foreground"><ImageIcon className="h-4 w-4" />Figure for this question</figcaption>{figures[active.id] && <Badge variant="outline">AI reconstruction · not the original printed figure</Badge>}<FigureViewer key={active.id} src={verifiedSource} alt={`Figure for question ${active.number}, page ${active.page}`} /></figure>}
    <div className="space-y-3"><Label htmlFor="paper-answer" className="text-base font-semibold">Your answer</Label><Textarea id="paper-answer" className="min-h-[240px] rounded-lg p-4 text-base leading-7 sm:min-h-[280px]" rows={8} maxLength={12000} placeholder="Write your answer here…" value={answers[active.id] ?? ''} onChange={e => { setAnswers(a => ({ ...a, [active.id]: e.target.value })); setGrades(g => { const n = { ...g }; delete n[active.id]; return n; }); }} disabled={busy} /></div>
    {!active.markScheme.trim() && <p className="text-sm text-muted-foreground">No matching mark scheme was found. AI marking is unavailable for this question.</p>}
    <Button className="h-12 w-full rounded-lg text-base" onClick={() => mark(active)} disabled={busy || !answers[active.id]?.trim() || !active.markScheme.trim() || !active.marks}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Mark my answer</Button>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {grade && <div className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-5"><div className="flex items-center justify-between"><h3 className="font-semibold">AI marking</h3><Badge>{grade.awarded} / {grade.maximum}</Badge></div><StudentText>{grade.feedback}</StudentText><div className="grid gap-4 sm:grid-cols-2"><div><h4 className="mb-2 text-sm font-semibold">Credited</h4>{grade.credited.length ? grade.credited.map((s, i) => <StudentText key={i} className="text-sm">{`• ${s}`}</StudentText>) : <p className="text-sm text-muted-foreground">No points credited</p>}</div><div><h4 className="mb-2 text-sm font-semibold">Missing / improve</h4>{grade.missing.map((s, i) => <StudentText key={i} className="text-sm">{`• ${s}`}</StudentText>)}</div></div></div>}
    <Accordion type="single" collapsible><AccordionItem value="scheme"><AccordionTrigger>Mark scheme & model answer</AccordionTrigger><AccordionContent className="space-y-4"><StudentText>{active.markScheme || 'No matched mark scheme.'}</StudentText>{active.modelAnswer && <><h4 className="font-semibold">AI model answer</h4><StudentText>{active.modelAnswer}</StudentText></>}</AccordionContent></AccordionItem></Accordion>
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={original}><ExternalLink className="mr-2 h-4 w-4" />Original PDF</Button>
  </section>}</div>;
}
