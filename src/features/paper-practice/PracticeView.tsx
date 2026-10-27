import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import StudentText from '@/components/StudentText';
import { gradeSchema, moleculeClassification, type Grade, type Paper, type PaperQuestion } from './model';
import { readableQuestion, questionStep } from './presentation';
import FigureViewer from './FigureViewer';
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
  return <div className="space-y-5"><Card className="bg-card/80 backdrop-blur-xl"><CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
    <div className="space-y-2"><Label>Topic</Label><Select value={topic} onValueChange={v => { setTopic(v); setSubtopic('all'); setIndex(0); setError(''); }} disabled={busy}><SelectTrigger aria-label="Practice topic"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All topics</SelectItem>{topics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-2"><Label>Subtopic</Label><Select value={subtopic} onValueChange={v => { setSubtopic(v); setIndex(0); setError(''); }} disabled={busy}><SelectTrigger aria-label="Practice subtopic"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All subtopics</SelectItem>{subtopics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
  </CardContent></Card>
  {!active ? <Card><CardContent className="py-14 text-center"><p className="font-medium">No questions in this selection yet</p><p className="mt-2 text-sm text-muted-foreground">Upload a paper pair or choose a paper from the library.</p></CardContent></Card> : <Card className="bg-card/80 backdrop-blur-xl"><CardHeader className="gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-muted-foreground">{active.paper.title} · Page {active.page}</p><h2 className="mt-1 text-xl font-semibold">Question {active.number}</h2></div><Badge variant="secondary">{active.marks ? `${active.marks} ${active.marks === 1 ? 'mark' : 'marks'}` : 'Marks not identified'}</Badge></div><div className="flex flex-wrap gap-2"><Badge variant="outline">{active.subtopic || 'Unsorted'}</Badge><span className="text-sm text-muted-foreground">{active.contentPoint}</span></div></CardHeader><CardContent className="space-y-5">
    <StudentText className="mx-auto max-w-3xl text-base">{readableQuestion(active.text, active.number)}</StudentText>
    {active.figure && !active.image && !figures[active.id] && <Button variant="outline" disabled={busy} onClick={() => drawFigure(active)}><Sparkles className="mr-2 h-4 w-4" />Reconstruct missing figure</Button>}
    {figures[active.id] && <div className="space-y-2"><Badge variant="outline">AI reconstruction · not the original printed figure</Badge><FigureViewer key={`ai-${active.id}`} src={figures[active.id]} alt="AI reconstruction of the described figure" /></div>}
    {active.image && <Accordion key={active.id} type="single" collapsible defaultValue={active.figure ? 'figure' : undefined}><AccordionItem value="figure"><AccordionTrigger>{active.figure ? 'Original figure / table' : 'Original page'}</AccordionTrigger><AccordionContent><FigureViewer src={active.image} alt={`Original printed question ${active.number}, page ${active.page}`} /></AccordionContent></AccordionItem></Accordion>}
    <Button variant="outline" size="sm" onClick={original}><ExternalLink className="mr-2 h-4 w-4" />Original PDF</Button>
    <div className="space-y-2"><Label htmlFor="paper-answer">Your answer</Label><Textarea id="paper-answer" rows={6} maxLength={12000} placeholder="Write your answer and working…" value={answers[active.id] ?? ''} onChange={e => { setAnswers(a => ({ ...a, [active.id]: e.target.value })); setGrades(g => { const n = { ...g }; delete n[active.id]; return n; }); }} disabled={busy} /></div>
    {!active.markScheme.trim() && <p className="text-sm text-muted-foreground">No matching mark scheme was found. AI marking is unavailable for this question.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><Button onClick={() => mark(active)} disabled={busy || !answers[active.id]?.trim() || !active.markScheme.trim() || !active.marks}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}Mark with AI</Button><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous question" disabled={busy || index === 0} onClick={() => { setIndex(i => i - 1); setError(''); }}><ChevronLeft className="h-4 w-4" /></Button><span className="text-sm text-muted-foreground">{Math.min(index + 1, filtered.length)} / {filtered.length}</span><Button variant="outline" aria-label="Skip question" disabled={busy || index >= filtered.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }}>Skip<ChevronRight className="ml-1 h-4 w-4" /></Button></div></div>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {grade && <div className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-5"><div className="flex items-center justify-between"><h3 className="font-semibold">AI marking</h3><Badge>{grade.awarded} / {grade.maximum}</Badge></div><StudentText>{grade.feedback}</StudentText><div className="grid gap-4 sm:grid-cols-2"><div><h4 className="mb-2 text-sm font-semibold">Credited</h4>{grade.credited.length ? grade.credited.map((s, i) => <StudentText key={i} className="text-sm">{`• ${s}`}</StudentText>) : <p className="text-sm text-muted-foreground">No points credited</p>}</div><div><h4 className="mb-2 text-sm font-semibold">Missing / improve</h4>{grade.missing.map((s, i) => <StudentText key={i} className="text-sm">{`• ${s}`}</StudentText>)}</div></div></div>}
    <Accordion type="single" collapsible><AccordionItem value="scheme"><AccordionTrigger>Mark scheme & model answer</AccordionTrigger><AccordionContent className="space-y-4"><StudentText>{active.markScheme || 'No matched mark scheme.'}</StudentText>{active.modelAnswer && <><h4 className="font-semibold">AI model answer</h4><StudentText>{active.modelAnswer}</StudentText></>}</AccordionContent></AccordionItem></Accordion>
  </CardContent></Card>}</div>;
}
