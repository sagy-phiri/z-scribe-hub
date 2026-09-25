import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { RefreshCcw, Zap, Activity, Layers, ShieldCheck, Flame, FileText } from "lucide-react";
import CoverageHeatmap from "@/components/CoverageHeatmap";
import PipelineMonitor from "@/components/PipelineMonitor";
import ExaminerReport from "@/components/ExaminerReport";
import SeedSubjectCard from "@/components/SeedSubjectCard";
import SeedAllSubjectsCard from "@/components/SeedAllSubjectsCard";
import { subjects } from "@/data/subjects";
import { seedEmptySubjects, EXAMINER_SUBJECTS } from "@/lib/seedSyllabus";

const ALL_SUBJECTS = "__ALL__";


type EngineState = {
  running: boolean;
  paused_reason: string | null;
  daily_job_budget: number;
  jobs_processed_today: number;
  last_tick_at: string | null;
  autonomous_subject_key?: string | null;
};

type JobRow = {
  stage: string | null;
  status: string;
  count: number;
};

type CoverageBySubject = {
  subject: string;
  objectives: number;
  covered: number;
  approved: number;
  avg_score: number;
};

type RecentAssessment = {
  id: string;
  subject: string;
  topic: string;
  subtopic: string | null;
  title: string | null;
  status: string;
  difficulty: string | null;
  total_marks: number | null;
  qa_score: number | null;
  created_at: string;
};

export default function AdminExaminer() {
  const { loading: adminLoading, isSuperAdmin } = useAdminAccess();
  const [state, setState] = useState<EngineState | null>(null);
  const [jobStats, setJobStats] = useState<JobRow[]>([]);
  const [coverage, setCoverage] = useState<CoverageBySubject[]>([]);
  const [recent, setRecent] = useState<RecentAssessment[]>([]);
  const [budgetInput, setBudgetInput] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);
  const [triggering, setTriggering] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState(ALL_SUBJECTS);

  const load = useCallback(async () => {
    setRefreshing(true);
    const all = selectedSubject === ALL_SUBJECTS;
    try {
      const jobsQuery = supabase.from("question_generation_jobs").select("stage,status");
      const covQuery = supabase.from("syllabus_coverage").select("subject,approved_count,coverage_score,assessments_count");
      const assQuery = supabase
        .from("assessment_objects")
        .select("id,subject,topic,subtopic,title,status,difficulty,total_marks,qa_score,created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      const [{ data: st }, jobs, cov, ass] = await Promise.all([
        supabase.from("autonomous_engine_state").select("*").eq("id", 1).maybeSingle(),
        all ? jobsQuery : jobsQuery.eq("subject", selectedSubject),
        all ? covQuery : covQuery.eq("subject", selectedSubject),
        all ? assQuery : assQuery.eq("subject", selectedSubject),
      ]);


      if (st) {
        setState(st as any);
        setBudgetInput(String((st as any).daily_job_budget ?? 40));
      }

      // Aggregate job stats
      const agg = new Map<string, number>();
      (jobs.data ?? []).forEach((j: any) => {
        const key = `${j.stage ?? "unknown"}|${j.status}`;
        agg.set(key, (agg.get(key) ?? 0) + 1);
      });
      setJobStats(
        Array.from(agg.entries()).map(([k, v]) => {
          const [stage, status] = k.split("|");
          return { stage, status, count: v };
        }).sort((a, b) => (a.stage ?? "").localeCompare(b.stage ?? "")),
      );

      // Coverage per subject
      const subj = new Map<string, { objectives: number; covered: number; approved: number; scoreSum: number }>();
      (cov.data ?? []).forEach((r: any) => {
        const s = r.subject ?? "unknown";
        const cur = subj.get(s) ?? { objectives: 0, covered: 0, approved: 0, scoreSum: 0 };
        cur.objectives += 1;
        if ((r.assessments_count ?? 0) > 0) cur.covered += 1;
        cur.approved += r.approved_count ?? 0;
        cur.scoreSum += Number(r.coverage_score ?? 0);
        subj.set(s, cur);
      });
      setCoverage(
        Array.from(subj.entries()).map(([subject, v]) => ({
          subject,
          objectives: v.objectives,
          covered: v.covered,
          approved: v.approved,
          avg_score: v.objectives ? v.scoreSum / v.objectives : 0,
        })),
      );

      setRecent((ass.data ?? []) as any);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to load");
    } finally {
      setRefreshing(false);
    }
  }, [selectedSubject]);

  // Initialise the subject picker from saved engine state once, on mount.
  useEffect(() => {
    if (adminLoading || !isSuperAdmin) return;
    supabase.from("autonomous_engine_state").select("autonomous_subject_key").eq("id", 1).maybeSingle()
      .then(({ data }) => { if (data?.autonomous_subject_key) setSelectedSubject(data.autonomous_subject_key); });
  }, [adminLoading, isSuperAdmin]);

  useEffect(() => {
    if (!adminLoading && isSuperAdmin) load();
  }, [adminLoading, isSuperAdmin, load]);

  // Auto-seed: any subject with zero objectives gets its syllabus points on first visit.
  useEffect(() => {
    if (adminLoading || !isSuperAdmin) return;
    seedEmptySubjects()
      .then(({ seeded, inserted }) => {
        if (seeded.length) {
          toast.success(`Loaded ${inserted} syllabus objectives for ${seeded.length} subject(s)`);
          load();
        }
      })
      .catch((e) => console.warn("auto-seed failed", e));
  }, [adminLoading, isSuperAdmin, load]);

  const toggleRunning = async () => {
    if (!state) return;
    const next = !state.running;
    const { error } = await supabase
      .from("autonomous_engine_state")
      .update({ running: next, paused_reason: next ? null : "manual", updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) return toast.error(error.message);
    toast.success(next ? "Engine resumed" : "Engine paused");
    load();
  };

  const saveBudget = async () => {
    const n = parseInt(budgetInput, 10);
    if (!Number.isFinite(n) || n < 0) return toast.error("Invalid budget");
    const { error } = await supabase
      .from("autonomous_engine_state")
      .update({ daily_job_budget: n, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) return toast.error(error.message);
    toast.success("Budget updated");
    load();
  };

  const trigger = async (fn: string, body: any = {}) => {
    setTriggering(fn);
    try {
      const { data, error } = await supabase.functions.invoke(fn, { body });
      if (error) throw error;
      toast.success(`${fn} ok`);
      console.log(fn, data);
      load();
    } catch (e: any) {
      toast.error(e.message ?? `${fn} failed`);
    } finally {
      setTriggering(null);
    }
  };

  const selectSubject = async (subject: string) => {
    setSelectedSubject(subject);
    const { error } = await supabase
      .from("autonomous_engine_state")
      .update({ autonomous_subject_key: subject, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) toast.error(`Could not save background subject: ${error.message}`);
  };

  if (adminLoading) return <LivingLayout><div className="p-8 text-center">Loading…</div></LivingLayout>;
  if (!isSuperAdmin) return <LivingLayout><div className="p-8 text-center">Admins only.</div></LivingLayout>;

  const running = state?.running ?? false;
  const budget = state?.daily_job_budget ?? 0;
  const usedToday = state?.jobs_processed_today ?? 0;
  const isAllSubjects = selectedSubject === ALL_SUBJECTS;


  return (
    <LivingLayout>
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Autonomous Examiner</h1>
            <p className="text-sm text-muted-foreground">Assessment engine coverage, jobs & controls.</p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
            <RefreshCcw className={`w-4 h-4 mr-2 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </header>

        <PipelineMonitor />

        {/* Engine state */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="w-4 h-4" /> Engine State
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-4">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Status</div>
              <div className="flex items-center gap-2">
                <Switch checked={running} onCheckedChange={toggleRunning} />
                <Badge variant={running ? "default" : "secondary"}>
                  {running ? "Running" : `Paused${state?.paused_reason ? ` — ${state.paused_reason}` : ""}`}
                </Badge>
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Daily budget</div>
              <div className="flex gap-2">
                <Input type="number" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} className="h-9" />
                <Button size="sm" onClick={saveBudget}>Save</Button>
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Used today</div>
              <div className="text-2xl font-semibold">{usedToday}<span className="text-sm text-muted-foreground">/{budget}</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Last tick</div>
              <div className="text-sm">{state?.last_tick_at ? new Date(state.last_tick_at).toLocaleString() : "—"}</div>
            </div>
          </CardContent>
        </Card>

        {/* Manual triggers */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="w-4 h-4" /> Manual Triggers
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Select value={selectedSubject} onValueChange={selectSubject}>
              <SelectTrigger className="w-64" aria-label="Subject for question generation">
                <SelectValue placeholder="Choose subject" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_SUBJECTS}>All subjects (rotating)</SelectItem>
                {EXAMINER_SUBJECTS.map(({ key, name }) => (
                  <SelectItem key={key} value={key}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={!!triggering} onClick={() => trigger("autonomous-orchestrator", isAllSubjects ? {} : { subject: selectedSubject })}>
              {triggering === "autonomous-orchestrator" ? "Generating…" : isAllSubjects ? "Generate (all subjects)" : "Generate selected subject"}
            </Button>
            <Button size="sm" variant="outline" disabled={!!triggering} onClick={() => trigger("assessment-engine", { limit: 3, ...(isAllSubjects ? {} : { subject: selectedSubject }) })}>
              {triggering === "assessment-engine" ? "Working…" : "Process 3 jobs"}
            </Button>
            <Button size="sm" variant="outline" disabled={!!triggering} onClick={() => trigger("ingest-syllabus-chunked", { action: "process", limit: 2 })}>
              {triggering === "ingest-syllabus-chunked" ? "Ingesting…" : "Ingest 2 chunks"}
            </Button>
            <Button size="sm" variant="outline" disabled={!!triggering} onClick={() => trigger("assessment-improve", { limit: 2 })}>

              {triggering === "assessment-improve" ? "Improving…" : "Self-improve (revise + retire)"}
            </Button>
          </CardContent>
        </Card>

        <Tabs defaultValue="heatmap">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="heatmap"><Flame className="w-4 h-4 mr-1" /> Heatmap</TabsTrigger>
            <TabsTrigger value="report"><FileText className="w-4 h-4 mr-1" /> Report</TabsTrigger>
            <TabsTrigger value="jobs"><Layers className="w-4 h-4 mr-1" /> Jobs</TabsTrigger>
            <TabsTrigger value="coverage"><ShieldCheck className="w-4 h-4 mr-1" /> Coverage</TabsTrigger>
            <TabsTrigger value="recent">Recent</TabsTrigger>
            <TabsTrigger value="seed">Subjects setup</TabsTrigger>
          </TabsList>

          <TabsContent value="heatmap" className="mt-4"><CoverageHeatmap selectedSubject={isAllSubjects ? undefined : selectedSubject} /></TabsContent>
          <TabsContent value="report" className="mt-4"><ExaminerReport selectedSubject={isAllSubjects ? undefined : selectedSubject} /></TabsContent>
          <TabsContent value="seed" className="mt-4 space-y-4"><SeedAllSubjectsCard /><SeedSubjectCard /></TabsContent>


          <TabsContent value="jobs" className="mt-4">
            <Card>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-muted-foreground bg-muted/40">
                    <tr><th className="px-4 py-2">Stage</th><th className="px-4 py-2">Status</th><th className="px-4 py-2 text-right">Count</th></tr>
                  </thead>
                  <tbody>
                    {jobStats.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">No jobs</td></tr>}
                    {jobStats.map((r, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-4 py-2 font-medium">{r.stage}</td>
                        <td className="px-4 py-2"><Badge variant={r.status === "failed" ? "destructive" : r.status === "done" ? "default" : "secondary"}>{r.status}</Badge></td>
                        <td className="px-4 py-2 text-right tabular-nums">{r.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="coverage" className="mt-4">
            <Card>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-muted-foreground bg-muted/40">
                    <tr>
                      <th className="px-4 py-2">Subject</th>
                      <th className="px-4 py-2 text-right">Objectives</th>
                      <th className="px-4 py-2 text-right">Covered</th>
                      <th className="px-4 py-2 text-right">Approved</th>
                      <th className="px-4 py-2 text-right">Avg score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coverage.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No coverage yet</td></tr>}
                    {coverage.map((c) => (
                      <tr key={c.subject} className="border-t">
                        <td className="px-4 py-2 font-medium capitalize">{c.subject}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.objectives}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.covered}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.approved}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{(c.avg_score * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="recent" className="mt-4">
            <Card>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-muted-foreground bg-muted/40">
                    <tr>
                      <th className="px-4 py-2">Title</th>
                      <th className="px-4 py-2">Subject</th>
                      <th className="px-4 py-2">Topic</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2 text-right">Marks</th>
                      <th className="px-4 py-2 text-right">QA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">Nothing generated yet</td></tr>}
                    {recent.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="px-4 py-2 max-w-xs truncate">{r.title ?? "—"}</td>
                        <td className="px-4 py-2 capitalize">{r.subject}</td>
                        <td className="px-4 py-2 text-muted-foreground truncate max-w-[10rem]">{r.topic}</td>
                        <td className="px-4 py-2"><Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>{r.status}</Badge></td>
                        <td className="px-4 py-2 text-right tabular-nums">{r.total_marks ?? "—"}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{r.qa_score != null ? (Number(r.qa_score) * 100).toFixed(0) + "%" : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </LivingLayout>
  );
}
