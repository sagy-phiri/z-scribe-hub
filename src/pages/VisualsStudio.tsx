import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { Activity, ExternalLink, Image as ImageIcon, Loader2, Pause, Play, RefreshCw, Sparkles, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import LivingLayout from "@/components/LivingLayout";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type FigureItem = {
  id: string;
  table: "assessment_objects" | "zscribe_questions";
  title: string;
  subject: string;
  topic: string;
  subtopic: string;
  prompt: string;
  provider: string;
  imageUrl: string | null;
  createdAt: string;
};

type MonitorData = {
  metrics: { needingFigures: number; generated: number; pending: number; generating: number };
  generated: FigureItem[];
  pending: FigureItem[];
};

type RunProgress = { completed: number; total: number };

const EMPTY_MONITOR: MonitorData = {
  metrics: { needingFigures: 0, generated: 0, pending: 0, generating: 0 },
  generated: [],
  pending: [],
};

async function invocationErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  const context = error && typeof error === "object" ? (error as { context?: unknown }).context : null;
  if (context instanceof Response) {
    const body = await context.clone().json().catch(() => null);
    if (typeof body?.error === "string") {
      const identity = typeof body.email === "string" && body.email
        ? ` (signed in as ${body.email}; role: ${body.profile_role || "none"})`
        : "";
      return `${body.error}${identity}`;
    }
  }
  return message || fallback;
}

const VisualsStudio = () => {
  const { isSuperAdmin, hasPermission, loading: accessLoading } = useAdminAccess();
  const [monitor, setMonitor] = useState<MonitorData>(EMPTY_MONITOR);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [autoPilot, setAutoPilot] = useState(false);
  const [active, setActive] = useState<FigureItem | null>(null);
  const [progress, setProgress] = useState<RunProgress>({ completed: 0, total: 0 });
  const runnerActive = useRef(false);
  const autoPilotActive = useRef(false);
  const autoStarted = useRef(false);
  const canGenerate = isSuperAdmin || hasPermission("visuals_studio.generate") || hasPermission("visuals_studio.edit");

  const loadMonitor = useCallback(async (showError = true) => {
    try {
      const { data, error } = await supabase.functions.invoke("generate-diagram", { body: { monitorFigures: true } });
      if (error) {
        if (showError) toast.error(await invocationErrorMessage(error, "Could not load visuals monitor"));
        setMonitor(EMPTY_MONITOR);
        return null;
      }
      if (!data?.metrics) {
        if (showError) toast.error(data?.error || "Could not load visuals monitor");
        setMonitor(EMPTY_MONITOR);
        return null;
      }
      const normalized: MonitorData = {
        metrics: {
          needingFigures: Number(data.metrics.needingFigures) || 0,
          generated: Number(data.metrics.generated) || 0,
          pending: Number(data.metrics.pending) || 0,
          generating: Number(data.metrics.generating) || 0,
        },
        generated: Array.isArray(data.generated) ? data.generated : [],
        pending: Array.isArray(data.pending) ? data.pending : [],
      };
      setMonitor(normalized);
      return normalized;
    } catch (err) {
      if (showError) toast.error(err instanceof Error ? err.message : "Failed to connect to visuals monitor");
      setMonitor(EMPTY_MONITOR);
      return null;
    }
  }, []);

  useEffect(() => {
    if (accessLoading || (!isSuperAdmin && !hasPermission("visuals_studio.view"))) return;
    let mounted = true;
    const refresh = async () => {
      const data = await loadMonitor(false);
      if (mounted) setLoading(false);
      return data;
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [accessLoading, hasPermission, isSuperAdmin, loadMonitor]);

  const runSequence = useCallback(async (autonomous: boolean) => {
    if (runnerActive.current) return;
    runnerActive.current = true;
    setRunning(true);
    const failedIds = new Set<string>();
    let completed = 0;
    let target = 0;

    try {
      const initial = await loadMonitor();
      target = autonomous ? (initial?.metrics.pending ?? 0) : Math.min(10, initial?.metrics.pending ?? 0);
      setProgress({ completed: 0, total: target });
      while (completed < target && (!autonomous || autoPilotActive.current)) {
        const current = await loadMonitor(false);
        if (!current || current.metrics.pending === 0) break;
        const nextItem = current.pending.find((item) => !failedIds.has(`${item.table}:${item.id}`)) || null;
        setActive(nextItem);

        const { data, error } = await supabase.functions.invoke("generate-diagram", {
          body: { batchMissingFigures: true, limit: 1, excludeIds: [...failedIds] },
        });
        if (error || !data) {
          toast.error(error ? await invocationErrorMessage(error, "Batch generation failed") : "Batch generation failed");
          break;
        }
        const item = data.items?.[0];
        if (!item) break;

        completed += 1;
        setProgress({ completed, total: target });
        if (item.status === "failed") {
          failedIds.add(`${item.table}:${item.id}`);
          toast.error(`${item.title}: ${item.error || "Generation failed"}`);
        }
        const updated = await loadMonitor(false);
        if (!updated || updated.metrics.pending === 0) break;
      }
    } finally {
      setActive(null);
      setRunning(false);
      runnerActive.current = false;
      if (autonomous) {
        autoPilotActive.current = false;
        setAutoPilot(false);
      }
      await loadMonitor(false);
    }
  }, [loadMonitor]);

  useEffect(() => {
    if (accessLoading || loading || !canGenerate || autoStarted.current || monitor.metrics.pending === 0) return;
    autoStarted.current = true;
    autoPilotActive.current = true;
    setAutoPilot(true);
    void runSequence(true);
  }, [accessLoading, canGenerate, loading, monitor.metrics.pending, runSequence]);

  const toggleAutoPilot = (enabled: boolean) => {
    autoPilotActive.current = enabled;
    setAutoPilot(enabled);
    if (enabled) void runSequence(true);
  };

  const generateOne = async (item: FigureItem, regenerate = false) => {
    if (runnerActive.current) return;
    setActive(item);
    runnerActive.current = true;
    setRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-diagram", {
        body: { figureFor: { table: item.table, id: item.id }, forceRegenerate: regenerate },
      });
      if (error) throw new Error(await invocationErrorMessage(error, "Figure generation failed"));
      if (!data?.success) throw new Error(data?.error || "Figure generation failed");
      toast.success(regenerate ? "Figure regenerated" : "Figure generated");
      await loadMonitor(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Figure generation failed");
    } finally {
      runnerActive.current = false;
      setRunning(false);
      setActive(null);
    }
  };

  if (accessLoading || loading) {
    return <LivingLayout><div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading visuals monitor</div></LivingLayout>;
  }
  if (!isSuperAdmin && !hasPermission("visuals_studio.view")) return <Navigate to="/" replace />;

  const progressValue = progress.total ? Math.round((progress.completed / progress.total) * 100) : 0;
  const metrics = [
    { label: "Need figures", value: monitor.metrics.needingFigures, detail: "Questions matching figure references", icon: ImageIcon },
    { label: "Generated and active", value: monitor.metrics.generated, detail: "Valid stored image URLs", icon: Sparkles },
    { label: "Currently generating", value: running ? 1 : 0, detail: active?.title || "No active generation", icon: Activity },
    { label: "Pending / missing", value: monitor.metrics.pending, detail: "Awaiting a generated figure", icon: WandSparkles },
  ];

  return (
    <LivingLayout>
      <div className="space-y-5 py-5">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-primary" />
              <Badge variant="outline" className="text-[10px] uppercase tracking-wider">Admin monitor</Badge>
            </div>
            <h1 className="text-2xl font-heading font-bold text-foreground">Visuals Monitor</h1>
            <p className="mt-1 text-sm text-muted-foreground">Question figures across assessment objects and practice questions.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Automatic provider failover</Badge>
              <Badge variant="outline">Cloudflare AI</Badge>
              <Badge variant="outline">Lovable AI</Badge>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {canGenerate && <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2">
              <span className="text-sm font-medium">{autoPilot ? "Auto-Pilot active" : "Auto-Pilot"}</span>
              <Switch checked={autoPilot} onCheckedChange={toggleAutoPilot} aria-label="Toggle Auto-Pilot" />
            </div>}
            <Button variant="outline" onClick={() => void loadMonitor()} disabled={running} aria-label="Refresh monitor"><RefreshCw className="h-4 w-4" /></Button>
            {canGenerate && <Button onClick={() => void runSequence(false)} disabled={running || monitor.metrics.pending === 0}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Generate Next Batch
            </Button>}
          </div>
        </header>

        {running && (
          <section className="space-y-2 rounded-md border border-primary/25 bg-primary/[0.04] p-4" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium"><Loader2 className="h-4 w-4 animate-spin text-primary" />{active ? `Generating: ${active.title}` : "Preparing the next figure"}</div>
              {autoPilot && <Button size="sm" variant="outline" onClick={() => toggleAutoPilot(false)}><Pause className="h-4 w-4" /> Pause Auto-Pilot</Button>}
            </div>
            {active && <p className="line-clamp-2 text-xs text-muted-foreground">{active.prompt}</p>}
            <Progress value={progressValue} className="h-2" />
            <p className="text-right text-xs tabular-nums text-muted-foreground">{progress.completed} / {progress.total}</p>
          </section>
        )}

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Visual generation metrics">
          {metrics.map(({ label, value, detail, icon: Icon }) => (
            <Card key={label} className="rounded-md border-border/80 bg-card/85 shadow-sm">
              <CardContent className="flex min-h-28 items-start justify-between gap-3 p-4">
                <div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-heading font-bold tabular-nums">{(value ?? 0).toLocaleString()}</p><p className="mt-1 truncate text-[11px] text-muted-foreground">{detail}</p></div>
                <Icon className="mt-1 h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          ))}
        </section>

        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-none border-b border-border bg-transparent p-0">
            <TabsTrigger value="generated" className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none">Generated <span className="ml-2 tabular-nums text-muted-foreground">{monitor.metrics.generated}</span></TabsTrigger>
            <TabsTrigger value="progress" className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none">Generating <span className="ml-2 tabular-nums text-muted-foreground">{running ? 1 : 0}</span></TabsTrigger>
            <TabsTrigger value="pending" className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none">Pending <span className="ml-2 tabular-nums text-muted-foreground">{monitor.metrics.pending}</span></TabsTrigger>
          </TabsList>
          <TabsContent value="generated">
            {monitor.generated.length === 0 ? <EmptyState text="No generated figures yet." /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{monitor.generated.map((item) => <GeneratedCard key={`${item.table}-${item.id}`} item={item} busy={running} canGenerate={canGenerate} onRegenerate={() => void generateOne(item, true)} />)}</div>}
          </TabsContent>
          <TabsContent value="progress">
            {active ? <Card className="rounded-md"><CardContent className="flex gap-4 p-4"><Loader2 className="mt-1 h-5 w-5 shrink-0 animate-spin text-primary" /><div className="min-w-0 space-y-2"><div className="flex flex-wrap items-center gap-2"><h2 className="font-heading font-semibold">{active.title}</h2><Badge variant="secondary">{active.subject || "Unspecified subject"}</Badge></div><p className="text-xs text-muted-foreground">{[active.topic, active.subtopic].filter(Boolean).join(" / ")}</p><p className="whitespace-pre-wrap text-sm text-muted-foreground">{active.prompt}</p></div></CardContent></Card> : <EmptyState text="No figure is being generated right now." />}
          </TabsContent>
          <TabsContent value="pending">
            {monitor.pending.length === 0 ? <EmptyState text="All matching questions have an active figure." /> : (
              <div className="overflow-hidden rounded-md border border-border bg-card/80">
                <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] gap-4 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-semibold uppercase text-muted-foreground md:grid"><span>Question</span><span>Subject / topic</span><span>Action</span></div>
                {monitor.pending.map((item) => <div key={`${item.table}-${item.id}`} className="grid gap-3 border-b border-border/70 px-4 py-3 last:border-0 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"><div className="min-w-0"><h3 className="truncate text-sm font-medium">{item.title}</h3><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.prompt}</p></div><div className="text-xs text-muted-foreground">{item.subject || "Unspecified subject"}<span className="mt-1 block">{[item.topic, item.subtopic].filter(Boolean).join(" / ")}</span></div>{canGenerate && <Button size="sm" variant="outline" onClick={() => void generateOne(item)} disabled={running}><Sparkles className="h-4 w-4" /> Generate Now</Button>}</div>)}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </LivingLayout>
  );
};

function GeneratedCard({ item, busy, canGenerate, onRegenerate }: { item: FigureItem; busy: boolean; canGenerate: boolean; onRegenerate: () => void }) {
  const provider = item.provider === "cloudflare" ? "Cloudflare" : item.provider;
  return (
    <Card className="overflow-hidden rounded-md border-border/80 bg-card/85">
      <div className="relative aspect-[4/3] bg-muted">
        {item.imageUrl && <img src={item.imageUrl} alt={item.title} loading="lazy" className="h-full w-full object-contain" />}
        <Badge variant="secondary" className="absolute left-2 top-2">{provider}</Badge>
        {item.imageUrl && <a href={item.imageUrl} target="_blank" rel="noreferrer" aria-label={`View full-size image: ${item.title}`} className="absolute right-2 top-2 rounded-md border bg-background/90 p-2 text-foreground hover:bg-background"><ExternalLink className="h-4 w-4" /></a>}
      </div>
      <CardContent className="space-y-3 p-4"><div className="min-w-0"><h3 className="truncate font-heading text-sm font-semibold">{item.title}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{[item.subject, item.subtopic].filter(Boolean).join(" · ")}</p></div><p className="line-clamp-3 min-h-12 text-xs text-muted-foreground">{item.prompt}</p>{canGenerate && <Button size="sm" variant="outline" onClick={onRegenerate} disabled={busy}><RefreshCw className="h-4 w-4" /> Regenerate</Button>}</CardContent>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">{text}</div>;
}

export default VisualsStudio;