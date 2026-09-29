import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import { subjects as SUBJECTS_DATA } from "@/data/subjects";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Layers, Sparkles, RefreshCcw, FileText, Image as ImageIcon, HelpCircle } from "lucide-react";
import { syllabusProviders } from "@/data/syllabusProviders";

const SubjectBuilder = () => {
  const { isSuperAdmin, hasPermission, loading: aLoading } = useAdminAccess();
  const navigate = useNavigate();
  const canGenerate = isSuperAdmin || hasPermission("subject_builder.generate");

  const [subjectKey, setSubjectKey] = useState("biology");
  const [summaries, setSummaries] = useState<Record<string, string>>({}); // "topic||sub" -> status
  const [questions, setQuestions] = useState<Record<string, number>>({});
  const [visuals, setVisuals] = useState<Record<string, string>>({});
  const [activeJob, setActiveJob] = useState<any | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  const subject = SUBJECTS_DATA[subjectKey];

  useEffect(() => { if (subject) loadContent(); }, [subjectKey]);
  useEffect(() => {
    if (!activeJob) return;
    const t = setInterval(refreshJob, 2000);
    return () => clearInterval(t);
  }, [activeJob?.id]);

  const loadContent = async () => {
    const [sums, qs, vis] = await Promise.all([
      supabase.from("zscribe_summaries").select("topic, subtopic, status").eq("subject", subject.name),
      supabase.from("zscribe_questions").select("topic, subtopic, status").eq("subject", subject.name),
      supabase.from("zscribe_visuals").select("topic, subtopic, status").eq("subject", subject.name),
    ]);
    const sMap: Record<string, string> = {};
    (sums.data ?? []).forEach((s: any) => { sMap[`${s.topic}||${s.subtopic}`] = s.status; });
    setSummaries(sMap);
    const qMap: Record<string, number> = {};
    (qs.data ?? []).forEach((q: any) => {
      const k = `${q.topic}||${q.subtopic}`;
      qMap[k] = (qMap[k] || 0) + 1;
    });
    setQuestions(qMap);
    const vMap: Record<string, string> = {};
    (vis.data ?? []).forEach((v: any) => { vMap[`${v.topic}||${v.subtopic}`] = v.status; });
    setVisuals(vMap);
  };

  const stats = useMemo(() => {
    let total = 0, sumDone = 0, qDone = 0, vDone = 0;
    subject?.topics.forEach((t) => t.subtopics.forEach((st) => {
      total++;
      const key = `${t.name}||${st}`;
      if (summaries[key]) sumDone++;
      if ((questions[key] ?? 0) >= 3) qDone++;
      if (visuals[key]) vDone++;
    }));
    return { total, sumDone, qDone, vDone };
  }, [subject, summaries, questions, visuals]);

  const refreshJob = async () => {
    if (!activeJob) return;
    if (activeJob.job_type === "summaries" && activeJob.status === "running") {
      await supabase.functions.invoke("batch-generate-summaries", { body: { action: "run", job_id: activeJob.id } });
    }
    const { data: job } = await supabase.from("batch_generation_jobs").select("*").eq("id", activeJob.id).maybeSingle();
    const { data: its } = await supabase.from("batch_generation_items").select("*").eq("job_id", activeJob.id).order("created_at");
    setActiveJob(job);
    setItems(its ?? []);
    if (job?.status === "paused" && (job.options as any)?.paused_reason) {
      toast.warning(`Generation paused: ${(job.options as any).paused_reason}`);
    }
    if (job?.status === "completed" || job?.status === "failed" || job?.status === "paused") {
      loadContent();
    }
  };

  const toggleJob = async () => {
    if (!activeJob) return;
    const action = activeJob.status === "running" ? "pause" : "resume";
    await supabase.functions.invoke("batch-generate-summaries", { body: { action, job_id: activeJob.id } });
    setActiveJob({ ...activeJob, status: action === "pause" ? "paused" : "running" });
  };

  const startBatch = async (jobType: "summaries" | "visuals" | "questions") => {
    if (jobType !== "summaries") {
      toast.info("Bulk generation is only available for summaries right now.");
      return;
    }
    const missing = subject.topics.flatMap((t) =>
      t.subtopics.filter((st) => !summaries[`${t.name}||${st}`]).map((st) => ({ topic: t.name, subtopic: st })));
    if (!missing.length) { toast.success("Every subtopic already has a summary."); return; }
    setGenerating(true);
    const { data, error } = await supabase.functions.invoke("batch-generate-summaries", {
      body: { action: "start", subject: subject.name, items: missing },
    });
    setGenerating(false);
    if (error || data?.error) { toast.error(data?.error ?? "Couldn't start generation. Please try again."); return; }
    if (!data?.job) { toast.success(data?.message ?? "Nothing to generate."); return; }
    toast.success(`Queued ${data.queued} missing summaries.`);
    setActiveJob(data.job);
    setItems([]);
  };
  const startAutopilot = async () => {
    setGenerating(true);
    let queued = 0, failedSubjects = 0;
    const keys = Array.from(new Set(syllabusProviders.flatMap((p) => p.subjectKeys)));
    for (const k of keys) {
      const s = SUBJECTS_DATA[k];
      if (!s) continue;
      const { data: existing } = await supabase.from("zscribe_summaries").select("topic, subtopic").eq("subject", s.name);
      const have = new Set((existing ?? []).map((r) => `${r.topic}||${r.subtopic}`));
      const items = s.topics.flatMap((t) => t.subtopics.map((st) => ({ topic: t.name, subtopic: st })))
        .filter((i) => !have.has(`${i.topic}||${i.subtopic}`)).slice(0, 500);
      if (!items.length) continue;
      const { data, error } = await supabase.functions.invoke("batch-generate-summaries", { body: { action: "start", subject: s.name, items } });
      if (error || data?.error) failedSubjects++; else queued += data?.queued ?? 0;
    }
    setGenerating(false);
    if (failedSubjects) toast.error(`${failedSubjects} subject(s) couldn't be queued. Please try again.`);
    toast.success(queued ? `Autopilot on: ${queued} summaries queued across all subjects.` : "Every subject already has its summaries.");
  };


  if (aLoading) return null;
  if (!isSuperAdmin && !hasPermission("subject_builder.view")) return <Navigate to="/" replace />;

  return (
    <LivingLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2"><Layers className="h-6 w-6 text-primary" /> Subject Builder</h1>
            <p className="text-sm text-muted-foreground mt-1">Generate and manage a whole subject in one place.</p>
          </div>
          <Select value={subjectKey} onValueChange={setSubjectKey}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {syllabusProviders.flatMap((provider) => provider.subjectKeys.map((k) => {
                const s = SUBJECTS_DATA[k];
                return <SelectItem key={k} value={k}>{s.icon} {provider.name}: {s.name}</SelectItem>;
              }))}
            </SelectContent>
          </Select>
        </div>

        <Card><CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="font-semibold flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Autopilot for every subject</div>
            <p className="text-xs text-muted-foreground mt-1">Queues every missing summary in all subjects. It keeps writing on its own every few minutes, even when this page is closed.</p>
          </div>
          <Button size="sm" disabled={!canGenerate || generating} onClick={startAutopilot}>Start autopilot</Button>
        </CardContent></Card>


        <div className="grid md:grid-cols-3 gap-4">
          <Card><CardContent className="p-4">
            <div className="flex items-center justify-between"><span className="text-sm">Summaries</span><FileText className="h-4 w-4 text-primary" /></div>
            <div className="text-2xl font-bold mt-2">{stats.sumDone}/{stats.total}</div>
            <Progress value={stats.total ? (stats.sumDone / stats.total) * 100 : 0} className="mt-2 h-2" />
            <Button size="sm" disabled={!canGenerate || generating} onClick={() => startBatch("summaries")} className="mt-3 w-full">
              <Sparkles className="h-3.5 w-3.5 mr-1" /> Generate missing
            </Button>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <div className="flex items-center justify-between"><span className="text-sm">Questions</span><HelpCircle className="h-4 w-4 text-primary" /></div>
            <div className="text-2xl font-bold mt-2">{stats.qDone}/{stats.total}</div>
            <Progress value={stats.total ? (stats.qDone / stats.total) * 100 : 0} className="mt-2 h-2" />
            <Button size="sm" disabled={!canGenerate || generating} onClick={() => startBatch("questions")} className="mt-3 w-full">
              <Sparkles className="h-3.5 w-3.5 mr-1" /> Generate missing
            </Button>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <div className="flex items-center justify-between"><span className="text-sm">Visuals</span><ImageIcon className="h-4 w-4 text-primary" /></div>
            <div className="text-2xl font-bold mt-2">{stats.vDone}/{stats.total}</div>
            <Progress value={stats.total ? (stats.vDone / stats.total) * 100 : 0} className="mt-2 h-2" />
            <Button size="sm" disabled={!canGenerate || generating} onClick={() => startBatch("visuals")} className="mt-3 w-full">
              <Sparkles className="h-3.5 w-3.5 mr-1" /> Generate missing
            </Button>
          </CardContent></Card>
        </div>

        {activeJob && (
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center justify-between">
              Active job: {activeJob.job_type}
              <Badge variant={activeJob.status === "running" ? "default" : "outline"}>{activeJob.status}</Badge>
            </CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-2 text-center text-xs mb-3">
                <div><div className="font-bold text-base">{activeJob.total_count}</div>total</div>
                <div className="text-green-500"><div className="font-bold text-base">{activeJob.generated_count}</div>done</div>
                <div className="text-amber-500"><div className="font-bold text-base">{activeJob.skipped_count}</div>skipped</div>
                <div className="text-red-500"><div className="font-bold text-base">{activeJob.failed_count}</div>failed</div>
              </div>
              <Progress value={activeJob.total_count ? ((activeJob.generated_count + activeJob.skipped_count + activeJob.failed_count) / activeJob.total_count) * 100 : 0} />
              <div className="max-h-48 overflow-auto mt-3 space-y-1 text-xs">
                {items.slice(-30).reverse().map((it) => (
                  <div key={it.id} className="flex justify-between border-b py-1">
                    <span>{it.topic} — {it.subtopic}</span>
                    <Badge variant="outline" className="text-[10px]">{it.status}</Badge>
                  </div>
                ))}
              </div>
              {activeJob.options?.paused_reason && <p className="text-xs text-destructive mt-2">{activeJob.options.paused_reason}</p>}
              <div className="flex gap-2 mt-3">
                <Button size="sm" variant="outline" onClick={refreshJob}><RefreshCcw className="h-3 w-3 mr-1" /> Refresh</Button>
                {activeJob.job_type === "summaries" && ["running", "paused"].includes(activeJob.status) && (
                  <Button size="sm" variant="outline" onClick={toggleJob}>{activeJob.status === "running" ? "Pause" : "Resume"}</Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">Content Map</CardTitle></CardHeader>
          <CardContent className="space-y-3 max-h-[500px] overflow-auto">
            {subject?.topics.map((t) => (
              <div key={t.id}>
                <div className="font-medium text-sm mb-1">{t.name}</div>
                <div className="grid grid-cols-1 gap-1">
                  {t.subtopics.map((st) => {
                    const key = `${t.name}||${st}`;
                    return (
                      <div key={st} className="flex items-center justify-between text-xs border rounded p-2">
                        <span>{st}</span>
                        <div className="flex gap-1">
                          <Badge variant={summaries[key] ? "default" : "outline"} className="text-[10px]">S {summaries[key] ?? "—"}</Badge>
                          <Badge variant={(questions[key] ?? 0) >= 3 ? "default" : "outline"} className="text-[10px]">Q {questions[key] ?? 0}</Badge>
                          <Badge variant={visuals[key] ? "default" : "outline"} className="text-[10px]">V {visuals[key] ?? "—"}</Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </LivingLayout>
  );
};

export default SubjectBuilder;
