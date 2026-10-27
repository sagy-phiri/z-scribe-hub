import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { subjects as SUBJECTS_DATA } from "@/data/subjects";
import { syllabusProviders } from "@/data/syllabusProviders";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Activity, Pause, Play, RefreshCcw, Sparkles } from "lucide-react";

type SummaryRow = { subject: string; topic: string; subtopic: string; status: string };
type Job = { id: string; subject: string; status: string; generated_count: number; failed_count: number; skipped_count: number; total_count: number; options: any; updated_at: string };

const SUBJECT_KEYS = Array.from(new Set(syllabusProviders.flatMap((p) => p.subjectKeys))).filter((k) => SUBJECTS_DATA[k]);

export default function SummaryCoverage({ selectedKey }: { selectedKey?: string }) {
  const [rows, setRows] = useState<SummaryRow[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(selectedKey ?? null);

  const load = useCallback(async () => {
    const [{ data: s }, { data: j }, { data: items }] = await Promise.all([
      supabase.from("zscribe_summaries").select("subject, topic, subtopic, status").limit(10000),
      supabase.from("batch_generation_jobs").select("*").eq("job_type", "summaries").order("updated_at", { ascending: false }).limit(100),
       supabase.from("batch_generation_items").select("subject, status").eq("item_type", "summary").in("status", ["pending", "running", "failed"]).limit(10000),
    ]);
    setRows((s ?? []) as SummaryRow[]);
    setJobs((j ?? []) as Job[]);
    const p: Record<string, number> = {}, f: Record<string, number> = {};
    (items ?? []).forEach((i: any) => {
      const target = i.status === "failed" ? f : p;
      target[i.subject] = (target[i.subject] ?? 0) + 1;
    });
    setPending(p);
    setFailed(f);
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (selectedKey) setOpen(selectedKey); }, [selectedKey]);

  const stats = useMemo(() => {
    const have = new Map<string, string>();
    rows.filter((r) => ["needs_review", "approved", "published", "ai_generated"].includes(r.status))
      .forEach((r) => have.set(`${r.subject}||${r.topic}||${r.subtopic}`, r.status));
    return SUBJECT_KEYS.map((k) => {
      const s = SUBJECTS_DATA[k];
      let total = 0, done = 0, approved = 0;
      const topics = s.topics.map((t) => {
        const subs = t.subtopics.map((st) => {
          const status = have.get(`${s.name}||${t.name}||${st}`);
          total++; if (status) done++; if (status === "approved" || status === "published") approved++;
          return { name: st, status };
        });
        return { name: t.name, subs, done: subs.filter((x) => x.status).length };
      });
      return { key: k, name: s.name, icon: s.icon, total, done, approved, topics };
    });
  }, [rows]);

  const overall = stats.reduce((a, s) => ({ total: a.total + s.total, done: a.done + s.done }), { total: 0, done: 0 });
  const running = jobs.filter((j) => j.status === "running");
  const paused = jobs.filter((j) => j.status === "paused");
  const pauseReason = paused.find((j) => j.options?.paused_reason)?.options?.paused_reason;
  const lastActivity = jobs[0]?.updated_at ? new Date(jobs[0].updated_at).toLocaleTimeString() : "—";
  const queued = Object.values(pending).reduce((a, b) => a + b, 0);
  const failedTotal = Object.values(failed).reduce((a, b) => a + b, 0);

  const startAutopilot = async () => {
    setBusy(true);
    const { error: enableError } = await supabase.from("ai_settings").update({ auto_summary_generation_enabled: true, autonomous_generation_enabled: true }).eq("id", 1);
    if (enableError) { setBusy(false); toast.error("Could not enable autopilot"); return; }
    const requests = stats.map(async (s) => {
      const items = s.topics.flatMap((t) => t.subs.filter((x) => !x.status).map((x) => ({ topic: t.name, subtopic: x.name })));
      if (!items.length || pending[s.name]) return { queued: 0, failed: false };
      const { data, error } = await supabase.functions.invoke("batch-generate-summaries", {
        body: { action: "start", subject: s.name, subject_key: s.key, items: items.slice(0, 500) },
      });
      return { queued: error || data?.error ? 0 : Number(data?.queued ?? 0), failed: Boolean(error || data?.error) };
    });
    const results = await Promise.all(requests);
    const count = results.reduce((sum, result) => sum + result.queued, 0);
    const failedCount = results.filter((result) => result.failed).length;
    // Kick the continuous writer immediately instead of waiting for the scheduler.
    await supabase.functions.invoke("batch-generate-summaries", { body: { action: "tick" } });
    setBusy(false);
    if (failedCount) toast.error(`${failedCount} subject(s) couldn't be queued. Please try again.`);
    toast.success(count ? `Autopilot on: ${count} summaries queued.` : "Nothing new to queue — autopilot is already covering everything.");
    load();
  };

  const setAll = async (action: "pause" | "resume") => {
    setBusy(true);
    const { error: settingError } = await supabase.from("ai_settings").update({ auto_summary_generation_enabled: action === "resume", ...(action === "resume" ? { autonomous_generation_enabled: true } : {}) }).eq("id", 1);
    if (settingError) { setBusy(false); toast.error("Could not save autopilot setting"); return; }
    const list = action === "pause" ? running : paused;
    for (const j of list) await supabase.functions.invoke("batch-generate-summaries", { body: { action, job_id: j.id } });
    if (action === "resume") supabase.functions.invoke("batch-generate-summaries", { body: { action: "tick" } });
    setBusy(false);
    toast.success(action === "pause" ? "Autopilot paused." : "Autopilot resumed.");
    load();
  };

  const tone = (pct: number) => pct >= 80 ? "bg-primary" : pct >= 40 ? "bg-primary/60" : pct > 0 ? "bg-primary/30" : "bg-muted";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2 flex-wrap">
          <Activity className="h-4 w-4 text-primary" /> Summary coverage & autopilot
          <Badge variant={running.length ? "default" : paused.length ? "destructive" : "secondary"} className="ml-auto">
            {running.length ? "RUNNING" : paused.length ? "PAUSED" : "IDLE"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          {[
            ["Written", `${overall.done}/${overall.total}`],
            ["Coverage", `${overall.total ? Math.round((overall.done / overall.total) * 100) : 0}%`],
            ["In queue", String(queued)],
             [failedTotal ? "Needs retry" : "Last activity", failedTotal ? String(failedTotal) : lastActivity],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-muted/50 p-2">
              <div className="text-lg font-bold">{v}</div>
              <div className="text-[11px] text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>
        {pauseReason && <p className="text-xs text-destructive">Paused: {pauseReason}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={startAutopilot} disabled={busy}><Sparkles className="h-3.5 w-3.5 mr-1" /> Start autopilot (all subjects)</Button>
          {running.length > 0 && <Button size="sm" variant="outline" onClick={() => setAll("pause")} disabled={busy}><Pause className="h-3.5 w-3.5 mr-1" /> Pause</Button>}
          {paused.length > 0 && <Button size="sm" variant="outline" onClick={() => setAll("resume")} disabled={busy}><Play className="h-3.5 w-3.5 mr-1" /> Resume</Button>}
          <Button size="sm" variant="ghost" onClick={load}><RefreshCcw className="h-3.5 w-3.5" /></Button>
        </div>

        <div className="space-y-2">
          {stats.map((s) => {
            const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
            return (
              <div key={s.key} className="rounded-xl border p-2">
                <button className="w-full text-left" onClick={() => setOpen(open === s.key ? null : s.key)}>
                  <div className="flex items-center justify-between text-sm gap-2">
                    <span className="truncate">{s.icon} {s.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">
                       {pending[s.name] ? `${pending[s.name]} queued · ` : ""}{failed[s.name] ? `${failed[s.name]} retry · ` : ""}{s.done}/{s.total} · {pct}%
                    </span>
                  </div>
                  <Progress value={pct} className="h-1.5 mt-1" />
                </button>
                {open === s.key && (
                  <div className="mt-3 space-y-2">
                    {s.topics.map((t) => (
                      <div key={t.name}>
                        <div className="text-xs font-medium mb-1">{t.name} <span className="text-muted-foreground">({t.done}/{t.subs.length})</span></div>
                        <div className="flex flex-wrap gap-1">
                          {t.subs.map((x) => (
                            <span key={x.name} title={x.status ?? "missing"}
                              className={`text-[10px] px-2 py-0.5 rounded-full ${x.status ? tone(x.status === "approved" || x.status === "published" ? 100 : 50) + " text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                              {x.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
