import { useEffect, useState } from "react";
import { useExaminerLiveRefresh } from "@/hooks/useExaminerLiveRefresh";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Terminal } from "lucide-react";
import { toast } from "sonner";

type LiveState = {
  running: boolean;
  continuous_generation: boolean;
  paused_reason: string | null;
  current_subject: string | null;
  current_topic: string | null;
  current_subtopic: string | null;
  current_stage: string | null;
  current_prompt: string | null;
  current_output: string | null;
  current_job_id: string | null;
  started_at: string | null;
  last_completed_at: string | null;
};

const STAGE_LABEL: Record<string, string> = {
  preparing_prompt: "Preparing prompt",
  waiting_for_ollama: "Waiting for Ollama",
  waiting_for_gemini: "Generating via Gemini (Ollama backup)",
  gemini_backup: "Gemini active (Ollama backup)",
  evaluating: "Evaluating",
  saving: "Saving",
  idle: "Idle",
  error: "Error",
  waiting_for_ollama_connection: "Ollama offline — waiting to reconnect",
};

export default function PipelineMonitor() {
  const [s, setS] = useState<LiveState | null>(null);

  useExaminerLiveRefresh(async () => {
    const { data } = await supabase.from("autonomous_engine_state").select("*").eq("id", 1).maybeSingle();
    if (data) setS(data as unknown as LiveState);
  });

  useEffect(() => {
    const fetchState = () =>
      supabase.from("autonomous_engine_state").select("*").eq("id", 1).maybeSingle()
        .then(({ data }) => data && setS(data as unknown as LiveState));
    fetchState();
    const channel = supabase
      .channel("examiner-live")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "autonomous_engine_state" },
        (p) => setS(p.new as unknown as LiveState))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const toggle = async (on: boolean) => {
    const { error: settingsError } = await supabase.from("ai_settings").update({ auto_question_generation_enabled: on, ...(on ? { autonomous_generation_enabled: true } : {}) }).eq("id", 1);
    if (settingsError) return toast.error("Could not save autonomous setting");
    const { error } = await supabase.from("autonomous_engine_state")
      .update({ continuous_generation: on, running: on, paused_reason: null })
      .eq("id", 1);
    if (error) return toast.error("Couldn't change continuous mode", { description: error.message });
    toast.success(on ? "Continuous mode on — the engine will keep generating" : "Continuous mode off");
    if (on) {
      const { data, error: startError } = await supabase.functions.invoke("autonomous-orchestrator", { body: {} });
      if (startError || data?.ok === false) toast.error("Could not start now. The scheduled tick will retry.");
    }
  };

  const stage = s?.current_stage ?? "idle";
  const active = !!s?.running && ["preparing_prompt", "waiting_for_ollama", "waiting_for_gemini", "gemini_backup", "evaluating", "saving"].includes(stage);
  const offline = stage === "waiting_for_ollama_connection" || stage === "error";

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-3 flex flex-row items-center justify-between gap-3 flex-wrap space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Terminal className="w-4 h-4" strokeWidth={1.75} /> Autonomous Pipeline Monitor
        </CardTitle>
        <label className="flex items-center gap-2 text-sm">
          Auto-Run Continuous Mode
          <Switch checked={!!s?.continuous_generation} onCheckedChange={toggle} />
        </label>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap text-sm">
          <span className="relative flex h-3 w-3">
            {active && <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />}
            <span className={`relative inline-flex h-3 w-3 rounded-full ${active ? "bg-primary" : offline ? "bg-destructive" : "bg-muted-foreground"}`} />
          </span>
          {s?.current_subject ? (
            <span className="font-medium break-words">
              {active ? "Generating" : "Last"}: <span className="capitalize">{s.current_subject}</span> › {s.current_topic} › {s.current_subtopic}
            </span>
          ) : <span className="text-muted-foreground">Nothing generated yet</span>}
          <Badge variant={offline ? "destructive" : "secondary"}>{STAGE_LABEL[stage] ?? stage}</Badge>
          {s?.current_job_id && <span className="text-xs text-muted-foreground">Job #{s.current_job_id.slice(0, 8)}</span>}
        </div>
        {s?.paused_reason && <p className="text-xs text-muted-foreground">{s.paused_reason}</p>}
        <Tabs defaultValue="output">
          <TabsList>
            <TabsTrigger value="prompt">Examiner prompt</TabsTrigger>
            <TabsTrigger value="output">AI output</TabsTrigger>
          </TabsList>
          <TabsContent value="prompt">
            <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap break-words">{s?.current_prompt || "No prompt yet."}</pre>
          </TabsContent>
          <TabsContent value="output">
            <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap break-words">
              {s?.current_output || (stage === "waiting_for_ollama" ? "Waiting for Ollama to respond…" : "No output yet.")}
            </pre>
          </TabsContent>
        </Tabs>
        {s?.last_completed_at && <p className="text-xs text-muted-foreground">Last assessment checked {new Date(s.last_completed_at).toLocaleString()}</p>}
      </CardContent>
    </Card>
  );
}
