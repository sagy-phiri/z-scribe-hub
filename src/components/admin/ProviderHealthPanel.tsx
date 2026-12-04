import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { runProviderDiagnostics, type ProviderHealthResult } from "@/services/providerDiagnostics";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Activity, Loader2, RefreshCcw, Square } from "lucide-react";
import { toast } from "sonner";

export default function ProviderHealthPanel() {
  const [results, setResults] = useState<ProviderHealthResult[]>([]);
  const [total, setTotal] = useState(0);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<ProviderHealthResult[]>([]);
  const abort = useRef<AbortController | null>(null);
  const load = async () => {
    const { data, error } = await supabase.from("ai_model_health_logs").select("provider,secret_name,model,status,http_status,latency_ms,error,checked_at").order("checked_at", { ascending: false }).limit(200);
    if (error) { toast.error("Could not load model health history."); return; }
    const seen = new Set<string>();
    setHistory((data ?? []).flatMap(row => {
      const key = `${row.provider}/${row.secret_name}/${row.model}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ provider: row.provider, secretName: row.secret_name, model: row.model, status: row.status as ProviderHealthResult["status"], httpStatus: row.http_status, latencyMs: row.latency_ms, error: row.error, checkedAt: row.checked_at }];
    }));
  };
  useEffect(() => { void load(); return () => abort.current?.abort(); }, []);
  const run = async () => {
    setRunning(true); setResults([]);
    abort.current = new AbortController();
    try {
      await runProviderDiagnostics("Reply briefly: AI connection OK.", { signal: abort.current.signal, onProgress: (rows, count) => { setResults(rows); setTotal(count); } });
      toast.success("Model health checks saved.");
    } catch (error) {
      if (!abort.current.signal.aborted) toast.error(error instanceof Error ? error.message : "Could not run provider checks.");
    } finally { setRunning(false); void load(); }
  };
  const rows = results.length ? results : history;
  return <section className="space-y-4 border-y border-border py-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5 text-primary" />AI model health</h2>
      <div className="flex gap-2">
        <Button variant="outline" size="icon" aria-label="Refresh model health" onClick={load} disabled={running}><RefreshCcw className="h-4 w-4" /></Button>
        {running ? <Button variant="outline" onClick={() => abort.current?.abort()}><Square className="mr-2 h-4 w-4" />Stop</Button> : <Button onClick={run}><Activity className="mr-2 h-4 w-4" />Test all text providers</Button>}
      </div>
    </div>
    {running && <div className="space-y-2"><span className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{results.length}/{total} checked</span><Progress value={total ? results.length / total * 100 : 0} /></div>}
    {!rows.length && <p className="text-sm text-muted-foreground">No model checks recorded yet.</p>}
    <div className="divide-y divide-border">
      {rows.map(row => <div key={`${row.provider}/${row.secretName}/${row.model}`} className="space-y-1 py-3">
        <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{row.provider}</span><Badge variant={row.status === "success" ? "secondary" : "outline"}>{row.status === "success" ? "Working" : "Needs attention"}</Badge><span className="text-xs text-muted-foreground">{row.latencyMs} ms · HTTP {row.httpStatus ?? "—"}</span></div>
        <p className="break-all text-xs text-muted-foreground">{row.model ?? "Model unavailable"} · {row.secretName}</p>
        {row.error && <p className="break-words text-sm text-destructive">{row.error}</p>}
        {row.checkedAt && <p className="text-xs text-muted-foreground">Checked {new Date(row.checkedAt).toLocaleString()}</p>}
      </div>)}
    </div>
  </section>;
}