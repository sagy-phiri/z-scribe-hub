import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles, ExternalLink, Image as ImageIcon, Award } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PracticePartCard, PracticeScenario } from '@/components/PracticePartCard';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import StudentText from '@/components/StudentText';
import { gradeSchema, PAPER_SUBJECTS, type Grade, type Paper, type PaperQuestion } from './model';
import { groupBySubtopic, questionContent, questionStep } from './presentation';
import FigureViewer from './FigureViewer';
import { figureSource, verifyFigure } from './figureValidation';
import { fetchLiveQuestions, markAnswer, markUploadedAnswer, type LivePracticeQuestion } from './engine';
import type { ActivityReporter } from './activity';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useQueryClient } from '@tanstack/react-query';
import { recordAttempt } from '@/services/attempts';
import { toast } from 'sonner';

type PracticeItem = PaperQuestion & {
  paper: Paper;
  liveApi?: { paperId: string; questionNumber: string };
};

export default function PracticeView({ papers, subject, onActivity }: { papers: Paper[]; subject: string; onActivity?: ActivityReporter }) {
   const { user } = useAuth();
   const queryClient = useQueryClient();
  const [topic, setTopic] = useState('all'); const [subtopic, setSubtopic] = useState('all'); const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({}); const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [figures, setFigures] = useState<Record<string, string>>({});
  const [questionSource, setQuestionSource] = useState<'local' | 'live'>('live');
  const [liveQuestions, setLiveQuestions] = useState<LivePracticeQuestion[]>([]);
  const [loadingLiveQuestions, setLoadingLiveQuestions] = useState(true);
  const [liveQuestionsError, setLiveQuestionsError] = useState('');
  const [liveRefresh, setLiveRefresh] = useState(0);
  useEffect(() => {
    if (questionSource !== 'live') return;
    const controller = new AbortController();
    let cancelled = false;
    setLoadingLiveQuestions(true); setLiveQuestionsError('');
    onActivity?.({ kind: 'pending', message: 'Loading questions from the live catalogue API.' });
    void fetchLiveQuestions(controller.signal).then(questions => {
      if (!cancelled) { setLiveQuestions(questions); onActivity?.({ kind: 'success', message: `${questions.length} live questions loaded.` }); }
    }).catch(e => {
      if (!cancelled && !controller.signal.aborted) {
        const message = e instanceof Error ? e.message : 'Could not load live questions.';
        setLiveQuestionsError(message); onActivity?.({ kind: 'error', message });
      }
    }).finally(() => {
      if (!cancelled) setLoadingLiveQuestions(false);
    });
    return () => { cancelled = true; controller.abort(); };
  }, [onActivity, questionSource, liveRefresh]);
  const drawFigure = async (q: PaperQuestion) => {
    setBusy(true); setError('');
    onActivity?.({ kind: 'pending', message: `Reconstructing the missing figure for part ${q.number}.` });
    try {
      const { data, error } = await supabase.functions.invoke('generate-diagram', { body: { paperFigure: { text: q.text, subject } } });
      if (error || !data?.imageUrl) throw new Error(data?.error || 'The figure could not be generated. The original PDF is still available.');
      setFigures(previous => ({ ...previous, [q.id]: data.imageUrl }));
      onActivity?.({ kind: 'success', message: 'Figure reconstruction received; checking it before display.' });
    } catch (e) { const message = e instanceof Error ? e.message : 'Could not draw this figure.'; setError(message); onActivity?.({ kind: 'error', message }); } finally { setBusy(false); }
  };
  const all = useMemo<PracticeItem[]>(() => {
    if (questionSource === 'local') return papers.filter(p => p.subject === subject).flatMap(p => p.questions
      .filter(q => !q.hubSubjectCode || q.hubSubjectCode === p.subject)
      .map(q => ({ ...q, paper: p })));
    const normalizeSubject = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    const catalogueSubject = PAPER_SUBJECTS.find(item => item.key === subject);
    const subjectAliases = [
      subject,
      catalogueSubject?.label ?? '',
      ...(catalogueSubject?.codes.replace(/\//g, ' ').split(/[,\s]+/) ?? []),
    ].map(normalizeSubject).filter(Boolean);
    return liveQuestions.filter(q => {
      if (!q.subject) return true;
      const title = normalizeSubject(q.subject.title);
      const code = normalizeSubject(q.subject.code);
      return subjectAliases.some(alias => title === alias || title.startsWith(alias) || code === alias);
    }).map(q => {
      const questionNumber = String(q.questionNumber);
      return {
        id: `${q.paperId}:${questionNumber}`,
        number: questionNumber,
        text: q.text,
        page: 1,
        marks: q.marks,
        topic: q.topicCode || '',
        subtopic: q.subtopicCode || '',
        contentPoint: '',
        markScheme: '',
        modelAnswer: '',
        diagramUrl: q.diagramUrl || undefined,
        figure: !!q.diagramUrl,
        classified: true,
        paper: { id: String(q.paperId), ownerId: '', title: `Paper ${q.paperId}`, subject, createdAt: '', questions: [], isShared: false, synced: true },
        liveApi: { paperId: String(q.paperId), questionNumber },
      };
    });
  }, [papers, subject, questionSource, liveQuestions]);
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
    try { for (const q of group) if (!grades[q.id] && answers[q.id]?.trim() && (q.liveApi || q.markScheme.trim()) && q.marks) await mark(q); } finally { setBusy(false); }
  };
  const mark = async (q: PracticeItem) => {
    if (q.liveApi) onActivity?.({ kind: 'pending', message: `Marking live catalogue part ${q.number}.` });
    try { const result = gradeSchema.parse(q.liveApi
      ? await markAnswer(q.liveApi.paperId, q.liveApi.questionNumber, answers[q.id] ?? '')
      : await markUploadedAnswer(subject, q, answers[q.id] ?? '', onActivity));
      if (result.maximum !== q.marks || result.awarded > q.marks) throw new Error('The marking service returned an inconsistent score. Please try again; your answer is preserved.');
      setGrades(g => ({ ...g, [q.id]: result }));
      onActivity?.({ kind: 'success', message: `Part ${q.number} marked: ${result.awarded}/${result.maximum}. Feedback is ready.` });
      if (user) {
        const attempt = await recordAttempt({
          source: "paper",
          questionRef: q.id,
          subjectKey: subject,
          topicId: q.topic || "paper",
          subtopic: q.subtopic || q.topic || "Past paper question",
          marksAwarded: result.awarded,
          marksMax: result.maximum,
          isCorrect: result.awarded >= result.maximum,
          answer: answers[q.id] ?? "",
          feedback: {
            feedback: result.feedback,
            credited: result.credited,
            missing: result.missing,
          },
        });
        if (attempt?.xp_gained) toast.success(`+${attempt.xp_gained} XP`);
        queryClient.invalidateQueries({ queryKey: ["progress"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      }
    } catch (e) { const message = e instanceof Error ? e.message : 'Marking failed. Your answer is preserved.'; setError(message); onActivity?.({ kind: 'error', message }); }
  };
  const original = async () => { if (!active) return; setError('');
    try { let url: string;
      if (active.paper.questionPdf) { url = URL.createObjectURL(active.paper.questionPdf); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
      if (!active.paper.questionFile) throw new Error('The original PDF is only available on the device where it was uploaded.');
      const { data, error } = await supabase.storage.from('paper-practice').createSignedUrl(active.paper.questionFile, 60); if (error) throw error; url = data.signedUrl; window.open(url, '_blank', 'noopener');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open PDF.'); }
  };
  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Practice question source">
        <Button type="button" variant={questionSource === 'local' ? 'default' : 'outline'} aria-pressed={questionSource === 'local'} onClick={() => { setQuestionSource('local'); setTopic('all'); setSubtopic('all'); setIndex(0); setAnswers({}); setGrades({}); setError(''); }}>My papers</Button>
        <Button type="button" variant={questionSource === 'live' ? 'default' : 'outline'} aria-pressed={questionSource === 'live'} onClick={() => { setQuestionSource('live'); setTopic('all'); setSubtopic('all'); setIndex(0); setAnswers({}); setGrades({}); setError(''); }}>Live questions{liveQuestions.length ? ` (${liveQuestions.length})` : ''}</Button>
      </div>
      {questionSource === 'live' && loadingLiveQuestions && <p role="status" className="text-sm text-muted-foreground">Loading live questions…</p>}
      {questionSource === 'live' && liveQuestionsError && <p role="alert" className="text-sm text-destructive">{liveQuestionsError}</p>}
      {questionSource === 'live' && <Button variant="ghost" size="sm" disabled={loadingLiveQuestions || busy} onClick={() => setLiveRefresh(value => value + 1)}>Retry loading live questions</Button>}
    </div>
    <div className="grid gap-4 border-b border-border pb-5 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>Topic</Label>
        <Select value={topic} onValueChange={v => { setTopic(v); setSubtopic('all'); setIndex(0); setError(''); }} disabled={busy}>
          <SelectTrigger aria-label="Practice topic"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All topics</SelectItem>{topics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Subtopic</Label>
        <Select value={subtopic} onValueChange={v => { setSubtopic(v); setIndex(0); setError(''); }} disabled={busy}>
          <SelectTrigger aria-label="Practice subtopic"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All subtopics</SelectItem>{subtopics.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </div>
    {!active
      ? <div className="border-y py-12 text-center"><p className="font-medium">{questionSource === 'live' ? 'No live questions in this selection yet' : 'No questions in this selection yet'}</p><p className="mt-2 text-sm text-muted-foreground">{questionSource === 'live' ? 'Try refreshing the page after the question service is available.' : 'Upload a paper pair or choose a paper from the library.'}</p></div>
      : <section className="space-y-5">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="h-fit">
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">Question {index + 1} of {groups.length}</CardTitle>
                <div className="flex gap-1">
                  <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Previous question" onClick={() => { setIndex(i => i - 1); setError(''); }} disabled={busy || index === 0}><ChevronLeft className="h-4 w-4" /></Button>
                  <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Next question" onClick={() => { setIndex(i => i + 1); setError(''); }} disabled={busy || index >= groups.length - 1}><ChevronRight className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {group.map(q => <Badge key={q.id} variant="outline">{q.number}</Badge>)}
                <Badge variant="secondary">{totalMarks} marks</Badge>
                <Badge variant="outline">Page {active.page}</Badge>
              </div>
              <div>
                <p className="text-sm font-semibold">{active.paper.title}</p>
                {active.topic && <p className="mt-1 text-xs text-muted-foreground">{active.topic} › {active.subtopic}</p>}
                {active.syllabusPointCode && <code className="mt-1 block text-xs text-muted-foreground">{active.syllabusPointCode}</code>}
                {active.contentPoint && <StudentText className="mt-2 text-xs text-muted-foreground">{active.contentPoint}</StudentText>}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {context && <PracticeScenario>{context}</PracticeScenario>}
              {figureOwner?.figure && !figureOwner.hubHasDiagram && !figureOwner.image && !figureSource(figureOwner) && !figures[figureOwner.id] && <Button variant="outline" disabled={busy} onClick={() => void drawFigure(figureOwner)}><Sparkles className="mr-2 h-4 w-4" />Reconstruct missing figure</Button>}
              {figureOwner?.hubHasDiagram && <div className="space-y-2 text-sm text-muted-foreground"><p>This question refers to a diagram in the original paper PDF. The text-only classification does not include the printed image.</p><Button variant="link" size="sm" className="h-auto p-0" onClick={() => void original()}>Open original paper PDF</Button></div>}
              {verifiedSource && verifiedSource === imageSource && figureOwner && <figure className="space-y-3 rounded-xl border p-3">
                <figcaption className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><ImageIcon className="h-4 w-4" />Figure for this question</figcaption>
                {figures[figureOwner.id] && <Badge variant="outline">AI reconstruction · not the original printed figure</Badge>}
                <FigureViewer key={figureOwner.id} src={verifiedSource} alt={`Figure for question ${figureOwner.number}, page ${figureOwner.page}`} />
              </figure>}
              <div className="space-y-3">
                {group.map((q, i) => <div key={q.id} className="space-y-1.5">
                  {q.sourceText && <div className="rounded-lg border border-primary/20 bg-primary/5 p-3"><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reading passage / source</p><StudentText>{q.sourceText}</StudentText></div>}
                  <PracticePartCard part={{ id: q.id, part_label: q.number, order_index: i, command_word: '', question_text: contentOf(q).prompt, marks: q.marks, model_answer: q.modelAnswer || null }}
                    answer={answers[q.id] ?? ''} maxLength={12000} disabled={busy}
                    onAnswerChange={value => { setAnswers(a => ({ ...a, [q.id]: value })); setGrades(gs => { const next = { ...gs }; delete next[q.id]; return next; }); }} />
                  {!q.liveApi && !q.markScheme.trim() && <p className="px-1 text-xs text-muted-foreground">No matching mark scheme was found for ({q.number}); AI marking is unavailable for this part.</p>}
                </div>)}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>{answered}/{group.length} parts answered</span><span>{totalMarks} marks total</span></div>
                <Progress value={group.length ? answered / group.length * 100 : 0} className="h-1.5" />
              </div>
            </CardContent>
          </Card>

          <Card className="h-fit">
            <CardHeader><CardTitle className="text-base">Your marks</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {!group.some(q => grades[q.id]) && <p className="text-sm text-muted-foreground">Answer the question and submit it to see how the mark scheme scores your response.</p>}
              {group.some(q => grades[q.id]) && <div className="flex items-center gap-3">
                <span className="text-3xl font-semibold">{awarded}<span className="text-lg text-muted-foreground"> / {maximum}</span></span>
                <Badge variant={awarded === maximum ? 'default' : awarded > 0 ? 'secondary' : 'destructive'}>{awarded === maximum ? 'Correct' : awarded > 0 ? 'Partially correct' : 'Review your answer'}</Badge>
              </div>}
              {group.map(q => {
                const grade = grades[q.id];
                if (!grade) return null;
                return <div key={q.id} className="space-y-2 border-t pt-3">
                  <div className="flex items-center justify-between text-sm font-medium"><span>Part ({q.number})</span><span>{grade.awarded}/{grade.maximum}</span></div>
                  <StudentText className="text-sm text-muted-foreground">{grade.feedback}</StudentText>
                  {grade.credited.length > 0 && <div><p className="text-xs font-semibold text-stat-green">Points you got</p><ul className="list-disc space-y-1 pl-5 text-sm">{grade.credited.map((point, i) => <li key={i}><StudentText inline>{point}</StudentText></li>)}</ul></div>}
                  {grade.missing.length > 0 && <div><p className="text-xs font-semibold text-destructive">Points to add</p><ul className="list-disc space-y-1 pl-5 text-sm">{grade.missing.map((point, i) => <li key={i}><StudentText inline>{point}</StudentText></li>)}</ul></div>}
                </div>;
              })}
              {graded
                ? <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
                    <p className="font-semibold text-primary">Overall · {maximum ? Math.round(awarded / maximum * 100) : 0}%</p>
                    <Button className="w-full gap-2" disabled={busy || index >= groups.length - 1} onClick={() => { setIndex(i => i + 1); setError(''); }}>Next question<ChevronRight className="h-4 w-4" /></Button>
                  </div>
                : <Button onClick={() => void markGroup()} disabled={busy || !group.some(q => answers[q.id]?.trim() && (q.liveApi || q.markScheme.trim()) && q.marks && !grades[q.id])} className="w-full gap-2">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}{busy ? 'Marking…' : 'Mark my answer'}
                  </Button>}
              {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            </CardContent>
          </Card>
        </div>
        <Accordion type="single" collapsible>
          <AccordionItem value="scheme">
            <AccordionTrigger>Mark scheme & model answer</AccordionTrigger>
            <AccordionContent className="space-y-4">{group.map(q => <div key={q.id} className="space-y-2">
              {group.length > 1 && <h4 className="text-sm font-semibold">({q.number})</h4>}
              <StudentText>{q.markScheme || 'No matched mark scheme.'}</StudentText>
              {q.modelAnswer && <><h5 className="text-sm font-semibold">AI model answer</h5><StudentText>{q.modelAnswer}</StudentText></>}
            </div>)}</AccordionContent>
          </AccordionItem>
        </Accordion>
        {questionSource === 'local' && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => void original()}><ExternalLink className="mr-2 h-4 w-4" />Original PDF</Button>}
      </section>}
  </div>;
}
