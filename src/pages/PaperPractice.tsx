import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { BookOpen, Upload, Sparkles, Loader2, CloudUpload, Trash2, RefreshCw, Download, FileText } from 'lucide-react';
import { toast } from 'sonner';
import LivingLayout from '@/components/LivingLayout';
import appIcon from '@/assets/app-icon.png';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { classificationSchema, PAPER_SUBJECTS, detectSubject, CLASSIFICATION_VERSION, type Paper } from '@/features/paper-practice/model';
import { extractPair, recropFigures } from '@/features/paper-practice/pdf';
import { cloudPapers, listLocal, saveLocal, syncPaper, removePaper } from '@/features/paper-practice/storage';
import { runEngine } from '@/features/paper-practice/engine';
import { supabase } from '@/integrations/supabase/client';
import PracticeView from '@/features/paper-practice/PracticeView';
import ActivityLog from '@/features/paper-practice/ActivityLog';
import LiveApiInspector from '@/features/paper-practice/LiveApiInspector';
import { shouldPauseSorting, sortingPercent, type PaperActivity, type ActivityReporter } from '@/features/paper-practice/activity';
const CLASSIFICATION_BATCH_SIZE = 1;
const CLASSIFICATION_REQUEST_INTERVAL_MS = 3500;
const sortedPointCount = (paper: Paper) => paper.questions.filter(q =>
  q.classified && q.classificationVersion === CLASSIFICATION_VERSION && !!q.syllabusPointCode).length;
export default function PaperPractice() {
  const { user, loading } = useAuth(); const [tab, setTab] = useState('practice'); const [subject, setSubject] = useState('biology');
  const userId = user?.id;
  const [uploadSubject, setUploadSubject] = useState('auto');
  const [title, setTitle] = useState(''); const [qp, setQp] = useState<File>(); const [ms, setMs] = useState<File>();
  const [papers, setPapers] = useState<Paper[]>([]); const [community, setCommunity] = useState<Paper[]>([]); const [library, setLibrary] = useState('local');
  const [active, setActive] = useState<Paper>(); const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(''); const [percent, setPercent] = useState(0); const [error, setError] = useState('');
  const [sortProcessed, setSortProcessed] = useState(0); const [sortTotal, setSortTotal] = useState(0);
  const [sortCount, setSortCount] = useState(0); const [sortActivity, setSortActivity] = useState(''); const [sortOutput, setSortOutput] = useState('');
  const [consent, setConsent] = useState(false); const [deleting, setDeleting] = useState<Paper>(); const stop = useRef(false);
  const [activity, setActivity] = useState<PaperActivity[]>([]);
  const report: ActivityReporter = useCallback(event => {
    setActivity(previous => [...previous.slice(-99), { ...event, id: crypto.randomUUID(), time: Date.now() }]);
  }, []);
  const extractionProgress = (message: string) => { setStage(message); report({ kind: 'info', message }); };
  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const local = await listLocal(userId); setPapers(local);
      try {
        const [own, shared] = await Promise.all([cloudPapers(userId), cloudPapers(userId, true)]);
        setPapers([...local, ...own.filter(p => !local.some(l => l.id === p.id))]); setCommunity(shared);
      } catch { setError('Community papers could not load. Your local papers are still available.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load papers.'); }
  }, [userId]);
  useEffect(() => {
    if (userId) void load();
    else { setPapers([]); setCommunity([]); setActive(undefined); }
    return () => { stop.current = true; };
  }, [load, userId]);
  const sort = async (paper: Paper) => {
    let current = paper; stop.current = false;
    const total = paper.questions.length;
    const isSorted = (q: Paper['questions'][number]) => q.classified
      && q.classificationVersion === CLASSIFICATION_VERSION
      && !!q.syllabusPointCode && !!q.contentPoint.trim();
    let processed = paper.questions.filter(isSorted).length;
    const failures: string[] = [];
    let lastFailure = '';
    let servicePaused = false;
    setSortTotal(total); setSortProcessed(processed); setSortCount(processed);
    setPercent(sortingPercent(processed, total));
    report({ kind: 'info', message: `${processed} of ${total} parts already sorted. Sorting one part per request.` });
    setStage(processed === total ? 'All questions are already sorted.' : 'Preparing classification…');
    setSortActivity('The syllabus mapper is preparing to classify question parts.');
    setSortOutput('');
    let lastClassificationResponseAt = 0;
    for (let i = 0; i < paper.questions.length; i += CLASSIFICATION_BATCH_SIZE) {
      if (stop.current) break;
      const batch = paper.questions.slice(i, i + CLASSIFICATION_BATCH_SIZE).filter(q => !isSorted(q)); if (!batch.length) continue;
      let pending = batch;
      let lastError = '';
      for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
        const partNames = pending.map(q => q.number).join(', ');
        setStage(`${attempt ? 'Retrying' : 'Sorting'} question parts ${partNames} · batch ${Math.floor(i / CLASSIFICATION_BATCH_SIZE) + 1} of ${Math.ceil(paper.questions.length / CLASSIFICATION_BATCH_SIZE)}`);
        setSortActivity(attempt
          ? 'The syllabus mapper returned an incomplete result. Retrying unresolved parts once.'
          : 'Sending each question part and its mark-scheme text to the syllabus mapper.');
        try {
          const waitMs = Math.max(0, CLASSIFICATION_REQUEST_INTERVAL_MS - (Date.now() - lastClassificationResponseAt));
          if (lastClassificationResponseAt && waitMs) await new Promise(resolve => window.setTimeout(resolve, waitMs));
          if (stop.current) break;
          let parsed: ReturnType<typeof classificationSchema.safeParse>;
          try {
            report({ kind: 'info', message: `${attempt ? 'Retrying' : 'Sorting'} part ${partNames}.` });
            parsed = classificationSchema.safeParse(await runEngine('classify', paper.subject, pending, report));
          } finally {
            lastClassificationResponseAt = Date.now();
          }
          const expectedIds = new Set(pending.map(q => q.id));
          const validRows = parsed.success
            ? parsed.data.questions.filter((row, index, rows) =>
              expectedIds.has(row.id)
              && rows.findIndex(candidate => candidate.id === row.id) === index
              && !!row.contentPointCode.trim() && !!row.topic.trim() && !!row.subtopic.trim() && !!row.contentPoint.trim())
            : [];
          if (!validRows.length) {
            lastError = 'The syllabus mapper returned no valid classification for this syllabus.';
            report({ kind: 'error', message: lastError });
            continue;
          }
          const classifiedIds = new Set(validRows.map(row => row.id));
          const results = { questions: validRows };
          current = { ...current, synced: false, questions: current.questions.map(q => {
            const r = results.questions.find(r => r.id === q.id); if (!r || !batch.some(b => b.id === q.id)) return q;
            // Keep printed question/scheme/marks as source evidence; the AI may only add classification and a labelled model answer.
            return { ...q, topic: r.topic, subtopic: r.subtopic, syllabusPointCode: r.contentPointCode, contentPoint: r.contentPoint, modelAnswer: q.markScheme ? r.modelAnswer : '', classified: true, classificationVersion: CLASSIFICATION_VERSION };
          }) };
          setSortCount(current.questions.filter(isSorted).length);
          setPercent(sortingPercent(current.questions.filter(isSorted).length, total));
          setSortOutput(`Syllabus mapper matched ${results.questions.map(r => {
            const q = batch.find(question => question.id === r.id);
            const objective = r.contentPoint.length > 180 ? `${r.contentPoint.slice(0, 177)}…` : r.contentPoint;
            return `${q?.number ?? r.id}: ${r.topic} › ${r.subtopic} · ${r.contentPointCode}${objective ? ` — ${objective}` : ''}`;
          }).join(' · ')}`);
          await saveLocal(current); setActive(current);
          report({ kind: 'success', message: `Part ${partNames} matched to ${validRows.map(r => `${r.topic} › ${r.subtopic} (${r.contentPointCode})`).join(', ')} and saved on this device.` });
          pending = pending.filter(q => !classifiedIds.has(q.id));
          if (!pending.length) break;
          lastError = 'The syllabus mapper returned an incomplete result. Retrying unresolved parts once.';
        } catch (e) {
          lastError = e instanceof Error ? e.message : 'The syllabus mapper could not classify this batch.';
          if (shouldPauseSorting(e)) { servicePaused = true; break; }
        }
      }
      processed += batch.length;
      setSortProcessed(processed);
      if (pending.length && !stop.current) {
        failures.push(...pending.map(q => q.number));
        lastFailure = lastError;
        setSortActivity(lastError);
        setSortOutput(`The syllabus mapper could not classify question parts ${pending.map(q => q.number).join(', ')}. Their extracted text and mark schemes are unchanged.`);
        console.warn('PaperPractice classification batch skipped', lastError);
      }
      if (servicePaused) break;
    }
    if (failures.length) setError(`The syllabus mapper could not classify question parts ${failures.join(', ')}. ${lastFailure} Your paper is saved; select Retry sorting to try again.`);
    const sorted = current.questions.filter(isSorted).length;
    const summary = stop.current ? 'Sorting stopped. Completed parts are saved.' : sorted === total ? `All ${total} parts sorted and saved.` : `Sorting paused: ${sorted} sorted, ${total - sorted} still unsorted. Select Retry sorting when ready.`;
    setSortActivity(summary);
    report({ kind: sorted === total ? 'success' : 'info', message: summary });
    await load(); return current;
  };
  const upload = async () => {
    if (!user || !qp || !ms) return; setBusy(true); setError(''); setPercent(0); setSortTotal(0); setSortProcessed(0); setSortCount(0); setSortActivity(''); setSortOutput(''); stop.current = false;
    try {
      setActivity([]);
      report({ kind: 'info', message: 'Reading your PDFs on this device.' });
      const questions = await extractPair(qp, ms, extractionProgress);
      const selectedSubject = uploadSubject === 'auto' ? detectSubject(`${qp.name} ${title} ${questions.slice(0, 8).map(q => q.text).join(' ')}`) : uploadSubject;
      setSubject(selectedSubject);
      const sourceSyllabusCode = `${qp.name} ${title}`.match(/(?<!\d)(0610|0180)(?!\d)/)?.[0];
      const paper: Paper = { id: crypto.randomUUID(), ownerId: user.id, title: (title.trim() || qp.name.replace(/\.pdf$/i, '')).slice(0, 160), subject: selectedSubject, createdAt: new Date().toISOString(), questions, questionPdf: qp, schemePdf: ms, isShared: false, synced: false, extractionVersion: 4, sourceSyllabusCode };
      await saveLocal(paper); setActive(paper); await load();
      report({ kind: 'success', message: `${questions.length} question parts extracted and saved. Subject: ${PAPER_SUBJECTS.find(s => s.key === selectedSubject)?.label || selectedSubject}.` });
      const sorted = await sort(paper); toast.success(sortedPointCount(sorted) === sorted.questions.length ? 'Paper saved and sorted' : 'Paper saved; sorting paused');
    } catch (e) { const message = e instanceof Error ? e.message : 'Could not process the PDFs.'; setError(message); report({ kind: 'error', message }); } finally { setBusy(false); setStage(''); }
  };
  const retry = async () => { if (!active) return; setBusy(true); setError(''); try { await sort(active); } catch(e) { setError(e instanceof Error ? e.message : 'Sorting failed.'); } finally { setBusy(false); setStage(''); } };
  const changeSubject = async (p: Paper, next: string) => {
    if (next === p.subject || busy) return; setBusy(true); setError('');
    report({ kind: 'info', message: 'Subject changed. Rechecking saved questions against the selected syllabus.' });
    try {
      const reset: Paper = {
        ...p,
        subject: next,
        synced: false,
        questions: p.questions.map(q => ({
          ...q,
          classified: false,
          topic: 'Unsorted',
          subtopic: 'Unsorted',
          contentPoint: '',
          syllabusPointCode: undefined,
          modelAnswer: '',
          classificationVersion: undefined,
        })),
      };
      await saveLocal(reset);
      setSubject(next);
      const sorted = await sort(reset);
      const updated = p.synced ? await syncPaper(sorted, p.isShared) : sorted;
      setActive(updated);
      await load();
      if (sortedPointCount(updated) === updated.questions.length) toast.success('Subject changed and paper re-sorted');
      else toast.info('Subject changed; some questions still need sorting.');
    }
    catch (e) { const message = e instanceof Error ? e.message : 'Could not change the subject.'; setError(message); report({ kind: 'error', message }); } finally { setBusy(false); setStage(''); }
  };
  const share = async (p: Paper, shared: boolean) => {
    if (shared && !consent) { setError('Confirm you have permission to share this paper and mark scheme.'); return; }
    setBusy(true); setError(''); report({ kind: 'pending', message: shared ? 'Saving the paper to the shared library.' : 'Saving a private cloud copy.' });
    try { const saved = await syncPaper(p, shared); setActive(saved); await load(); toast.success(shared ? 'Shared with the community' : 'Saved privately to your account'); report({ kind: 'success', message: shared ? 'Paper shared with the community.' : 'Private cloud copy saved.' }); }
    catch(e) { const message = `Your local copy is safe. ${e instanceof Error ? e.message : 'Cloud save failed.'}`; setError(message); report({ kind: 'error', message }); } finally { setBusy(false); }
  };
  const open = async (p: Paper) => {
    setSubject(p.subject); setError(''); setActive(p); setSortTotal(0); setSortActivity(''); setSortOutput('');
    if (p.extractionVersion !== 4) {
      setBusy(true);
      setStage('Improving question layout and diagrams');
      report({ kind: 'info', message: 'Refreshing the saved paper from its original PDFs.' });
      try {
        const getPdf = async (blob: Blob | undefined, path: string | undefined) => {
          if (blob) return blob;
          if (!path) return undefined;
          const { data, error } = await supabase.storage.from('paper-practice').download(path);
          if (error) throw error;
          return data;
        };
        const [questionPdf, schemePdf] = await Promise.all([getPdf(p.questionPdf, p.questionFile), getPdf(p.schemePdf, p.schemeFile)]);
        if (questionPdf) {
          const questions = schemePdf ? (await extractPair(questionPdf, schemePdf, extractionProgress)).map(q => {
            const old = p.questions.find(o => o.number === q.number);
            return old ? { ...old, text: q.text, page: q.page, marks: q.marks, markScheme: q.markScheme, image: q.image, figure: q.figure } : q;
          }) : await recropFigures(questionPdf, p.questions, extractionProgress);
          const updated = { ...p, questions, questionPdf, schemePdf, extractionVersion: 4, synced: false };
          setActive(updated);
          if (p.ownerId === user?.id) { await saveLocal(updated); await load(); }
          report({ kind: 'success', message: 'Question layout refreshed from the original PDF.' });
        }
      }
      catch { const message = 'We could not refresh this paper’s layout. Your saved questions are safe; the original PDF is still available.'; setError(message); report({ kind: 'error', message }); }
      finally { setBusy(false); setStage(''); }
    }
    setTab('practice');
  };
  const download = async (p: Paper) => { if (!user) return; try { await saveLocal({ ...p, ownerId: user.id, id: crypto.randomUUID(), synced: false, isShared: false, questionFile: undefined, schemeFile: undefined }); await load(); toast.success('Questions saved to this device'); } catch(e) { setError(e instanceof Error ? e.message : 'Local save failed.'); } };
  if (loading) return <LivingLayout><div className="py-20 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></div></LivingLayout>;
  const shown = library === 'local' ? papers : community;
  const practicePapers = active ? [active] : papers;
  return <LivingLayout showBrand={false}><Helmet><title>PaperPractice | Z-Scribe</title><meta name="description" content="Upload past papers and mark schemes, classify questions against stored syllabus objectives, and practise with AI marking in Z-Scribe." /></Helmet>
  <div className="space-y-5 py-5"><header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5"><div className="flex min-w-0 items-center gap-3"><Link to="/chat" aria-label="Open AI chat" className="shrink-0"><img src={appIcon} alt="Z-Scribe" className="h-10 w-10 object-contain" /></Link><div className="min-w-0"><h1 className="text-2xl font-bold">PaperPractice</h1><p className="mt-1 text-sm text-muted-foreground">Live questions. Focused practice.</p></div></div></header>
  <LiveApiInspector />
  {active?.subject === 'biology' && (active.sourceSyllabusCode === '0610' || (!active.sourceSyllabusCode && /\b0610\b/.test(active.title))) && <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-foreground">This is a Cambridge IGCSE 0610 paper. The mapper currently has Biology 0180 only, so syllabus matches use 0180 as an approximate fallback.</div>}
  <Tabs value={tab} onValueChange={setTab}>{tab !== 'upload' && <Button variant="ghost" size="sm" onClick={() => setTab('upload')}>← Upload or choose a paper</Button>}
  {error && <div role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
  {busy && stage && sortTotal === 0 && <p role="status" className="mt-4 flex items-center gap-2 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{stage}</p>}
  {sortTotal > 0 && (busy || sortOutput) && <div role={busy ? 'status' : 'region'} aria-live="polite" className="mt-4 space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
    <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-foreground">{busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Sparkles className="h-4 w-4 shrink-0 text-primary" />}{busy ? stage : sortActivity}</p><span className="shrink-0 font-semibold text-primary">{percent}%</span></div>
    <Progress value={percent} /><p className="text-xs text-muted-foreground">{sortCount} / {sortTotal} question parts sorted · {sortProcessed} checked · {sortTotal - sortCount} remaining</p>
    {busy && <p className="text-xs text-foreground">{sortActivity}</p>}
    {sortOutput && <p className="text-xs leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Latest classification: </span>{sortOutput}</p>}
  </div>}
  <ActivityLog events={activity} />
  <TabsContent value="upload" className="space-y-5 pt-3">
    {!user && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
      <span>Sign in to upload papers, save your personal library, and keep it synced.</span>
      <Button asChild size="sm"><Link to="/auth">Sign in</Link></Button>
    </div>}
    <Card className="bg-card/80 backdrop-blur-xl">
      <CardHeader><CardTitle className="text-lg">Add a past paper</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="paper-title">Paper title</Label>
            <Input id="paper-title" placeholder="Optional" maxLength={160} value={title} onChange={e => setTitle(e.target.value)} disabled={busy} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="paper-subject">Subject</Label>
            <Select value={uploadSubject} onValueChange={setUploadSubject} disabled={busy}>
              <SelectTrigger id="paper-subject"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Detect automatically</SelectItem>
                {PAPER_SUBJECTS.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Choose a subject, or let Z-Scribe detect it from the paper.</p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {[{ id: 'question-pdf', label: 'Question paper PDF', set: setQp, file: qp }, { id: 'scheme-pdf', label: 'Mark scheme PDF', set: setMs, file: ms }].map(f => (
            <div key={f.id} className="space-y-3 rounded-lg border border-dashed border-primary/30 bg-primary/5 p-5">
              <FileText className="h-6 w-6 text-primary" />
              <Label htmlFor={f.id} className="block">{f.label}</Label>
              <Input id={f.id} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e => {
                const file = e.target.files?.[0];
                if (file && file.size > 20 * 1024 * 1024) { setError('Each PDF must be smaller than 20 MB.'); e.target.value = ''; f.set(undefined); return; }
                f.set(file);
              }} />
              <p className="truncate text-xs text-muted-foreground">{f.file?.name || 'Typed or scanned PDF · up to 20 MB'}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button disabled={!user || busy || !qp || !ms} onClick={upload}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Upload & Sort</Button>
          {busy && <Button variant="outline" onClick={() => { stop.current = true; toast.info('Sorting will stop after the current request.'); }}>Stop sorting</Button>}
        </div>
      </CardContent>
    </Card>
    {active && <Card className="bg-card/80 backdrop-blur-xl"><CardContent className="space-y-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{active.title}</h2><Badge variant="secondary">{sortedPointCount(active)} / {active.questions.length} sorted</Badge></div>
      <Progress value={sortedPointCount(active) / Math.max(1, active.questions.length) * 100} />
      <p className="text-sm text-muted-foreground">{active.questions.filter(q => !q.markScheme.trim()).length} questions without a matched mark scheme · {active.questions.filter(q => !q.marks).length} without printed marks</p>
      <div className="flex flex-wrap gap-3"><Button disabled={busy} onClick={() => open(active)}><Sparkles className="mr-2 h-4 w-4" />Practise this paper</Button><Button variant="outline" disabled={busy} onClick={retry}><RefreshCw className="mr-2 h-4 w-4" />Retry sorting</Button></div>
    </CardContent></Card>}
  </TabsContent>
  <TabsContent value="practice" className="pt-3"><PracticeView papers={practicePapers} subject={subject} onActivity={report} /></TabsContent>
  <TabsContent value="upload" forceMount className={tab === 'upload' ? 'space-y-5 pt-3' : 'hidden'}><h2 className="pt-2 text-lg font-semibold">Your papers</h2><div className="flex flex-wrap items-center justify-between gap-3"><Tabs value={library} onValueChange={setLibrary}><TabsList><TabsTrigger value="local">My local papers</TabsTrigger><TabsTrigger value="shared">Shared community</TabsTrigger></TabsList></Tabs><Button variant="outline" size="icon" aria-label="Refresh paper library" onClick={load}><RefreshCw className="h-4 w-4" /></Button></div><div className="flex items-start gap-2"><Checkbox id="share-permission" checked={consent} onCheckedChange={v => setConsent(v === true)} /><Label htmlFor="share-permission" className="text-sm leading-relaxed">I have permission to share these papers and mark schemes with the community.</Label></div>
  {!shown.length ? <Card><CardContent className="py-12 text-center"><BookOpen className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h2 className="font-medium">{library === 'local' ? 'No saved papers yet' : 'No community papers yet'}</h2><p className="mt-2 text-sm text-muted-foreground">{library === 'local' ? 'Your uploads are saved on this device first.' : 'Only papers explicitly shared by their owners appear here.'}</p></CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{shown.map(p => <Card key={p.id} className="bg-card/80 backdrop-blur-xl"><CardContent className="space-y-4 pt-6"><div><h2 className="break-words font-semibold">{p.title}</h2><p className="mt-1 text-sm text-muted-foreground">{PAPER_SUBJECTS.find(s => s.key === p.subject)?.label || p.subject} · {p.questions.length} questions</p>{p.ownerId === user.id && <Select value={p.subject} onValueChange={v => void changeSubject(p, v)} disabled={busy}><SelectTrigger className="mt-3 h-9" aria-label={`Subject for ${p.title}`}><SelectValue /></SelectTrigger><SelectContent>{PAPER_SUBJECTS.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent></Select>}</div><div className="flex flex-wrap gap-2"><Badge variant="outline">{p.isShared ? 'Community' : p.synced ? 'Private cloud copy' : 'On this device'}</Badge><Badge variant="secondary">{sortedPointCount(p)} sorted</Badge></div><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => open(p)}>Practise</Button>{p.ownerId === user.id ? <><Button variant="outline" disabled={busy} onClick={() => share(p, false)}><CloudUpload className="mr-2 h-4 w-4" />{p.isShared ? 'Make private' : 'Save to cloud'}</Button>{!p.isShared && <Button variant="outline" disabled={busy || !consent} onClick={() => share(p, true)}>Share</Button>}<Button variant="ghost" size="icon" aria-label={`Delete ${p.title}`} disabled={busy} onClick={() => setDeleting(p)}><Trash2 className="h-4 w-4" /></Button></> : <Button variant="outline" onClick={() => download(p)}><Download className="mr-2 h-4 w-4" />Save locally</Button>}</div></CardContent></Card>)}</div>}</TabsContent>
  </Tabs></div>
  <AlertDialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(undefined); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this paper?</AlertDialogTitle><AlertDialogDescription>This removes your local copy and any cloud or community copy you own. Other students’ local copies are not removed.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => { if (!deleting) return; try { await removePaper(deleting); if (active?.id === deleting.id) setActive(undefined); await load(); } catch(e) { setError(e instanceof Error ? e.message : 'Deletion failed.'); } }}>Delete paper</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </LivingLayout>;
}
