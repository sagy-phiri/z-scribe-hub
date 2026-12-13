import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { BookOpen, Upload, Sparkles, Loader2, CloudUpload, Trash2, RefreshCw, Download, FileText, Wifi } from 'lucide-react';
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
import { PAPER_SUBJECTS, type Paper } from '@/features/paper-practice/model';
import { extractPair, extractPdfText, recropFigures } from '@/features/paper-practice/pdf';
import { cloudPapers, listLocal, saveLocal, syncPaper, removePaper } from '@/features/paper-practice/storage';
import { supabase } from '@/integrations/supabase/client';
import { getHubUploadSnapshot, isHubUploadActive, markHubUploadInterrupted, startHubClassification, stopHubUpload, subscribeHubUpload, testHubConnection, type HubSyllabus, type HubUploadSnapshot } from '@/features/paper-practice/hubUpload';
import PracticeView from '@/features/paper-practice/PracticeView';
import ActivityLog from '@/features/paper-practice/ActivityLog';
import LiveApiInspector from '@/features/paper-practice/LiveApiInspector';
import { type PaperActivity, type ActivityReporter } from '@/features/paper-practice/activity';
const sortedPointCount = (paper: Paper) => paper.questions.filter(q => q.classified && !!q.syllabusPointCode).length;
export default function PaperPractice() {
  const { user, loading } = useAuth(); const [tab, setTab] = useState('practice'); const [subject, setSubject] = useState('biology');
  const userId = user?.id;
  const [uploadSubject, setUploadSubject] = useState('');
  const [title, setTitle] = useState(''); const [qp, setQp] = useState<File>(); const [ms, setMs] = useState<File>(); const [source, setSource] = useState<File>();
  const [hubSubjects, setHubSubjects] = useState<HubSyllabus[]>([]); const [subjectsLoading, setSubjectsLoading] = useState(false); const [subjectsError, setSubjectsError] = useState('');
  const [preparedTexts, setPreparedTexts] = useState<Record<string, { paperText: string; markSchemeText: string; sourceText?: string }>>({});
  const [papers, setPapers] = useState<Paper[]>([]); const [community, setCommunity] = useState<Paper[]>([]); const [library, setLibrary] = useState('local');
  const [active, setActive] = useState<Paper>(); const [busy, setBusy] = useState(false);
  const classificationLock = useRef(false);
  const [stage, setStage] = useState(''); const [error, setError] = useState('');
  const [uploadSnapshot, setUploadSnapshot] = useState<HubUploadSnapshot>();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [consent, setConsent] = useState(false); const [deleting, setDeleting] = useState<Paper>();
  const [activity, setActivity] = useState<PaperActivity[]>([]);
  const report: ActivityReporter = useCallback(event => {
    setActivity(previous => [...previous.slice(-99), { ...event, id: crypto.randomUUID(), time: Date.now() }]);
  }, []);
  const extractionProgress = (message: string) => { setStage(message); report({ kind: 'info', message }); };
  const loadSubjects = useCallback(async () => {
    if (!userId) return;
    setSubjectsLoading(true); setSubjectsError('');
    try {
      const subjects = await testHubConnection();
      setHubSubjects(subjects);
      setUploadSubject(current => subjects.some(item => item.subject_code === current) ? current : subjects[0].subject_code);
      report({ kind: 'success', message: `Hub connection verified. ${subjects.length} supported subjects loaded.` });
    } catch (e) {
      setSubjectsError(e instanceof Error ? e.message : 'Could not load supported subjects from the Hub.');
      setHubSubjects([]);
    } finally { setSubjectsLoading(false); }
  }, [report, userId]);
  useEffect(() => { if (userId) void loadSubjects(); }, [loadSubjects, userId]);
  const activeId = active?.id;
  useEffect(() => {
    if (!activeId) { setUploadSnapshot(undefined); return; }
    const update = () => {
      const snapshot = getHubUploadSnapshot(activeId);
      setUploadSnapshot(snapshot);
      if (snapshot) setActive(current => current?.id === activeId ? {
        ...current,
        questions: snapshot.questions,
        uploadState: snapshot.state,
        uploadProgress: snapshot.progress,
        uploadCurrent: snapshot.current,
        uploadError: snapshot.error,
      } : current);
    };
    update();
    return subscribeHubUpload(activeId, update);
  }, [activeId]);
  const snapshotStartedAt = uploadSnapshot?.startedAt;
  useEffect(() => {
    if (snapshotStartedAt === undefined) return;
    const update = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - snapshotStartedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [snapshotStartedAt]);
  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const local = await Promise.all((await listLocal(userId)).map(markHubUploadInterrupted));
      setPapers(local);
      try {
        const [ownRows, shared] = await Promise.all([cloudPapers(userId), cloudPapers(userId, true)]);
        const own = await Promise.all(ownRows.map(markHubUploadInterrupted));
        const ownerPapers = [...local, ...own.filter(p => !local.some(l => l.id === p.id))];
        setPapers(ownerPapers); setCommunity(shared);
      } catch { setError('Community papers could not load. Your local papers are still available.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load papers.'); }
  }, [userId]);
  useEffect(() => {
    if (userId) void load();
    else { setPapers([]); setCommunity([]); setActive(undefined); }
  }, [load, userId]);
  const pdfBlob = async (paper: Paper, blob: Blob | undefined, path: string | undefined) => {
    if (blob) return blob;
    if (!path) return undefined;
    const { data, error } = await supabase.storage.from('paper-practice').download(path);
    if (error) throw error;
    return data;
  };
  const classify = async (paper: Paper, subjectCode = paper.hubSubjectCode ?? paper.subject) => {
    if (!user || classificationLock.current || isHubUploadActive(paper.id)) return;
    const syllabus = hubSubjects.find(item => item.subject_code === subjectCode);
    if (!syllabus) { setError('Select a subject supported by the Hub before classification.'); return; }
    classificationLock.current = true;
    setBusy(true); setError('');
    try {
      let texts = preparedTexts[paper.id];
      if (!texts) {
        setStage('Loading the original PDFs for extraction.');
        const [paperPdf, schemePdf, sourcePdf] = await Promise.all([
          pdfBlob(paper, paper.questionPdf, paper.questionFile),
          pdfBlob(paper, paper.schemePdf, paper.schemeFile),
          pdfBlob(paper, paper.sourcePdf, paper.sourceFile),
        ]);
        if (!paperPdf || !schemePdf) throw new Error('The original question paper and mark scheme are required. Reopen this paper on the device where its PDFs are available.');
        const [paperText, markSchemeText, sourceText] = await Promise.all([
          extractPdfText(paperPdf, extractionProgress),
          extractPdfText(schemePdf, extractionProgress),
          sourcePdf ? extractPdfText(sourcePdf, extractionProgress) : Promise.resolve(undefined),
        ]);
        if (!paperText.trim() || !markSchemeText.trim()) throw new Error('The question paper and mark scheme must contain readable text before classification.');
        texts = { paperText, markSchemeText, ...(sourceText === undefined ? {} : { sourceText }) };
        setPreparedTexts(previous => ({ ...previous, [paper.id]: texts! }));
      }
      setStage('Sending the paper to the Study Hub.');
      let upload = paper;
      if (!upload.synced) upload = await syncPaper(upload, false);
      const updated = await startHubClassification({ paper: upload, subject: syllabus, ...texts });
      setActive(updated); setSubject(updated.subject); setUploadSnapshot(getHubUploadSnapshot(updated.id));
      await load();
      if (updated.uploadState === 'completed') toast.success('Paper classification completed');
      else if (updated.uploadError) setError(updated.uploadError);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not classify this paper.';
      setError(message); report({ kind: 'error', message });
    } finally { classificationLock.current = false; setBusy(false); setStage(''); }
  };
  const upload = async () => {
    if (!user || !qp || !ms || !uploadSubject || classificationLock.current) return; classificationLock.current = true; setBusy(true); setError('');
    try {
      setActivity([]);
      report({ kind: 'info', message: 'Saving the original PDFs to your private account storage.' });
      const paper: Paper = {
        id: crypto.randomUUID(), ownerId: user.id,
        title: (title.trim() || qp.name.replace(/\.pdf$/i, '')).slice(0, 160),
        subject: uploadSubject, hubSubjectCode: uploadSubject,
        hubSubjectName: hubSubjects.find(item => item.subject_code === uploadSubject)?.subject_name,
        createdAt: new Date().toISOString(), questions: [],
        questionPdf: qp, schemePdf: ms, sourcePdf: source,
        paperPdfName: qp.name, schemePdfName: ms.name, sourcePdfName: source?.name,
        uploadState: 'preparing', isShared: false, synced: false, extractionVersion: 4,
      };
      await saveLocal(paper);
      setActive(paper);
      const saved = await syncPaper(paper, false);
      setActive(saved); setSubject(saved.subject); setPreparedTexts({});
      await load();
      setStage('Extracting question paper, mark scheme, and optional reading insert.');
      const [paperText, markSchemeText, sourceText] = await Promise.all([
        extractPdfText(qp, extractionProgress),
        extractPdfText(ms, extractionProgress),
        source ? extractPdfText(source, extractionProgress) : Promise.resolve(undefined),
      ]);
      if (!paperText.trim() || !markSchemeText.trim()) throw new Error('The question paper and mark scheme must contain readable text before classification.');
      setPreparedTexts(previous => ({ ...previous, [saved.id]: { paperText, markSchemeText, ...(sourceText === undefined ? {} : { sourceText }) } }));
      const ready = { ...saved, questionPdf: qp, schemePdf: ms, sourcePdf: source };
      setActive(ready);
      report({ kind: 'success', message: `Original PDFs saved privately and extracted for ${hubSubjects.find(item => item.subject_code === uploadSubject)?.subject_name ?? uploadSubject}. Start classification when ready.` });
      toast.success('Paper saved and ready to classify');
    } catch (e) { const message = e instanceof Error ? e.message : 'Could not process the PDFs.'; setError(message); report({ kind: 'error', message }); } finally { classificationLock.current = false; setBusy(false); setStage(''); }
  };
  const retry = async () => { if (!active) return; await classify(active, active.hubSubjectCode ?? active.subject); };
  const changeSubject = async (p: Paper, next: string) => {
    if (next === (p.hubSubjectCode ?? p.subject) || busy || isHubUploadActive(p.id)) return;
    setBusy(true); setError('');
    try {
      const syllabus = hubSubjects.find(item => item.subject_code === next);
      const changed = { ...p, subject: next, hubSubjectCode: next, hubSubjectName: syllabus?.subject_name, uploadState: 'preparing' as const, uploadError: undefined, uploadProgress: 0 };
      const saved = p.synced ? await syncPaper(changed, p.isShared) : changed;
      if (!p.synced) await saveLocal(saved);
      setActive(saved); setSubject(next); await load();
      toast.info('Subject updated. Select Retry classification to explicitly reclassify this paper.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not change the subject.'); }
    finally { setBusy(false); }
  };
  const share = async (p: Paper, shared: boolean) => {
    if (shared && !consent) { setError('Confirm you have permission to share this paper and mark scheme.'); return; }
    setBusy(true); setError(''); report({ kind: 'pending', message: shared ? 'Saving the paper to the shared library.' : 'Saving a private cloud copy.' });
    try { const saved = await syncPaper(p, shared); setActive(saved); await load(); toast.success(shared ? 'Shared with the community' : 'Saved privately to your account'); report({ kind: 'success', message: shared ? 'Paper shared with the community.' : 'Private cloud copy saved.' }); }
    catch(e) { const message = `Your local copy is safe. ${e instanceof Error ? e.message : 'Cloud save failed.'}`; setError(message); report({ kind: 'error', message }); } finally { setBusy(false); }
  };
  const open = async (p: Paper) => {
    setSubject(p.subject); setError(''); setActive(p); setUploadSnapshot(getHubUploadSnapshot(p.id));
    if (p.extractionVersion !== 4 && !p.hubSubjectCode && !p.hubAttemptId) {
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
  const activeQuestions = active?.questions.filter(q => !q.hubSubjectCode || q.hubSubjectCode === (active.hubSubjectCode ?? active.subject)) ?? [];
  return <LivingLayout showBrand={false}><Helmet><title>PaperPractice | Z-Scribe</title><meta name="description" content="Upload past papers and mark schemes, classify questions against stored syllabus objectives, and practise with AI marking in Z-Scribe." /></Helmet>
  <div className="space-y-5 py-5"><header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5"><div className="flex min-w-0 items-center gap-3"><Link to="/chat" aria-label="Open AI chat" className="shrink-0"><img src={appIcon} alt="Z-Scribe" className="h-10 w-10 object-contain" /></Link><div className="min-w-0"><h1 className="text-2xl font-bold">PaperPractice</h1><p className="mt-1 text-sm text-muted-foreground">Live questions. Focused practice.</p></div></div></header>
  <LiveApiInspector />
  <Tabs value={tab} onValueChange={setTab}>{tab !== 'upload' && <Button variant="ghost" size="sm" onClick={() => setTab('upload')}>← Upload or choose a paper</Button>}
  {error && <div role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
  {busy && stage && !uploadSnapshot && <p role="status" className="mt-4 flex items-center gap-2 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{stage}</p>}
  {active?.uploadState && <div role={uploadSnapshot?.state === 'processing' ? 'status' : 'region'} aria-live="polite" className="mt-4 space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex items-center gap-2 text-foreground">{active.uploadState === 'processing' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Sparkles className="h-4 w-4 shrink-0 text-primary" />}{uploadSnapshot?.message ?? (active.uploadError || `Classification ${active.uploadState}.`)}</p>
      <span className="shrink-0 font-semibold text-primary">{uploadSnapshot?.progress ?? active.uploadProgress ?? 0}%</span>
    </div>
    <Progress value={uploadSnapshot?.progress ?? active.uploadProgress ?? 0} />
    <p className="text-xs text-muted-foreground">
      {uploadSnapshot?.current ? `Question ${uploadSnapshot.current} · ` : ''}{uploadSnapshot?.done != null && uploadSnapshot.total != null ? `${uploadSnapshot.done} / ${uploadSnapshot.total} reported · ` : ''}
      {(uploadSnapshot?.received ?? activeQuestions.filter(q => q.hubQuestionId).length)} questions saved · {Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s elapsed
    </p>
    {(uploadSnapshot?.error || active.uploadError) && <p role="alert" className="text-sm text-destructive">{uploadSnapshot?.error ?? active.uploadError}</p>}
    {isHubUploadActive(active.id) && <Button variant="outline" size="sm" onClick={() => stopHubUpload(active.id)}>Stop classification</Button>}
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <div className="flex items-center gap-2 text-sm">
            <Wifi className="h-4 w-4 text-primary" />
            {subjectsLoading ? 'Checking Study Hub connection…' : subjectsError ? subjectsError : `Connected to Study Hub · ${hubSubjects.length} supported subjects`}
          </div>
          <Button variant="outline" size="sm" disabled={!user || subjectsLoading} onClick={() => void loadSubjects()}>
            {subjectsLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Test Hub connection
          </Button>
        </div>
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
                {hubSubjects.map(s => <SelectItem key={s.subject_code} value={s.subject_code}>{s.subject_name} ({s.subject_code})</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Subjects are loaded directly from the Study Hub.</p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {[{ id: 'question-pdf', label: 'Question paper PDF', set: setQp, file: qp, required: true }, { id: 'scheme-pdf', label: 'Mark scheme PDF', set: setMs, file: ms, required: true }, { id: 'source-pdf', label: 'Reading insert / source booklet (optional)', set: setSource, file: source, required: false }].map(f => (
            <div key={f.id} className="space-y-3 rounded-lg border border-dashed border-primary/30 bg-primary/5 p-5">
              <FileText className="h-6 w-6 text-primary" />
              <Label htmlFor={f.id} className="block">{f.label}</Label>
              <Input id={f.id} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e => {
                const file = e.target.files?.[0];
                if (file && file.size > 20 * 1024 * 1024) { setError('Each PDF must be smaller than 20 MB.'); e.target.value = ''; f.set(undefined); return; }
                f.set(file);
              }} />
              <p className="truncate text-xs text-muted-foreground">{f.file?.name || `${f.required ? 'Required' : 'Optional'} · PDF up to 20 MB`}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button disabled={!user || busy || subjectsLoading || !hubSubjects.length || !uploadSubject || !qp || !ms} onClick={upload}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Upload PDFs & Prepare</Button>
        </div>
        <p className="text-xs text-muted-foreground">The PDFs are saved privately and extracted before classification. Scanned pages use the app’s existing OCR support.</p>
      </CardContent>
    </Card>
    {active && <Card className="bg-card/80 backdrop-blur-xl"><CardContent className="space-y-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{active.title}</h2><Badge variant="secondary">{activeQuestions.length} questions for this subject</Badge></div>
      <p className="text-sm text-muted-foreground">Question paper: {active.paperPdfName ?? '—'} · Mark scheme: {active.schemePdfName ?? '—'}{active.sourcePdfName ? ` · Insert: ${active.sourcePdfName}` : ''}</p>
      {(active.uploadState === 'preparing' || (!active.uploadState && !!(active.questionPdf || active.questionFile))) && <Button disabled={busy || isHubUploadActive(active.id)} onClick={() => void classify(active)}><Sparkles className="mr-2 h-4 w-4" />Start classification</Button>}
      {active.uploadState && ['failed', 'partial', 'interrupted', 'completed'].includes(active.uploadState) && <Button variant="outline" disabled={busy || isHubUploadActive(active.id)} onClick={() => void retry()}><RefreshCw className="mr-2 h-4 w-4" />Retry classification</Button>}
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={() => open(active)}>Practise this paper</Button></div>
    </CardContent></Card>}
  </TabsContent>
  <TabsContent value="practice" className="pt-3"><PracticeView papers={practicePapers} subject={subject} onActivity={report} /></TabsContent>
  <TabsContent value="upload" forceMount className={tab === 'upload' ? 'space-y-5 pt-3' : 'hidden'}><h2 className="pt-2 text-lg font-semibold">Your papers</h2><div className="flex flex-wrap items-center justify-between gap-3"><Tabs value={library} onValueChange={setLibrary}><TabsList><TabsTrigger value="local">My local papers</TabsTrigger><TabsTrigger value="shared">Shared community</TabsTrigger></TabsList></Tabs><Button variant="outline" size="icon" aria-label="Refresh paper library" onClick={load}><RefreshCw className="h-4 w-4" /></Button></div><div className="flex items-start gap-2"><Checkbox id="share-permission" checked={consent} onCheckedChange={v => setConsent(v === true)} /><Label htmlFor="share-permission" className="text-sm leading-relaxed">I have permission to share these question papers, mark schemes, and any reading inserts with the community.</Label></div>
  {!shown.length ? <Card><CardContent className="py-12 text-center"><BookOpen className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h2 className="font-medium">{library === 'local' ? 'No saved papers yet' : 'No community papers yet'}</h2><p className="mt-2 text-sm text-muted-foreground">{library === 'local' ? 'Your uploads are saved on this device first.' : 'Only papers explicitly shared by their owners appear here.'}</p></CardContent></Card> : <div className="grid gap-4 md:grid-cols-2">{shown.map(p => <Card key={p.id} className="bg-card/80 backdrop-blur-xl"><CardContent className="space-y-4 pt-6"><div><h2 className="break-words font-semibold">{p.title}</h2><p className="mt-1 text-sm text-muted-foreground">{p.hubSubjectName ?? PAPER_SUBJECTS.find(s => s.key === p.subject)?.label ?? p.subject} · {p.questions.length} questions</p>{p.ownerId === user?.id && <Select value={hubSubjects.some(s => s.subject_code === (p.hubSubjectCode ?? p.subject)) ? (p.hubSubjectCode ?? p.subject) : undefined} onValueChange={v => void changeSubject(p, v)} disabled={busy || isHubUploadActive(p.id)}><SelectTrigger className="mt-3 h-9" aria-label={`Subject for ${p.title}`}><SelectValue placeholder="Choose a Hub subject" /></SelectTrigger><SelectContent>{hubSubjects.map(s => <SelectItem key={s.subject_code} value={s.subject_code}>{s.subject_name} ({s.subject_code})</SelectItem>)}</SelectContent></Select>}</div><div className="flex flex-wrap gap-2"><Badge variant="outline">{p.isShared ? 'Community' : p.synced ? 'Private cloud copy' : 'On this device'}</Badge><Badge variant="secondary">{p.questions.length} questions · {p.uploadState ?? 'not classified'}</Badge></div><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => open(p)}>Practise</Button>{p.ownerId === user?.id ? <><Button variant="outline" disabled={busy} onClick={() => share(p, false)}><CloudUpload className="mr-2 h-4 w-4" />{p.isShared ? 'Make private' : 'Save to cloud'}</Button>{!p.isShared && <Button variant="outline" disabled={busy || !consent} onClick={() => share(p, true)}>Share</Button>}<Button variant="ghost" size="icon" aria-label={`Delete ${p.title}`} disabled={busy} onClick={() => setDeleting(p)}><Trash2 className="h-4 w-4" /></Button></> : <Button variant="outline" onClick={() => download(p)}><Download className="mr-2 h-4 w-4" />Save locally</Button>}</div></CardContent></Card>)}</div>}</TabsContent>
  </Tabs></div>
  <AlertDialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(undefined); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this paper?</AlertDialogTitle><AlertDialogDescription>This removes your local copy and any cloud or community copy you own. Other students’ local copies are not removed.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => { if (!deleting) return; try { await removePaper(deleting); if (active?.id === deleting.id) setActive(undefined); await load(); } catch(e) { setError(e instanceof Error ? e.message : 'Deletion failed.'); } }}>Delete paper</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </LivingLayout>;
}
