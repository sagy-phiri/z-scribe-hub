import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { subjects as SUBJECTS_DATA } from "@/data/subjects";
import InteractiveSummary from "@/components/InteractiveSummary";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Radio, Eye, Loader2 } from "lucide-react";

type Item = {
  id: string; subject: string; topic: string; subtopic: string; status: string;
  prompt: string | null; output: string | null; error_message: string | null;
  started_at: string | null; updated_at: string;
};

const findKeys = (subject: string, topic: string) => {
  for (const [key, s] of Object.entries(SUBJECTS_DATA)) {
    if (s.name !== subject) continue;
    const t = s.topics.find((x) => x.name === topic);
    return { subjectKey: key, topicId: t?.id ?? "" };
  }
  return { subjectKey: "", topicId: "" };
};

const parse = (t: string | null): any => {
  if (!t) return null;
  const c = t.replace(/```json|```/g, "").trim();
  try { return JSON.parse(c); } catch { /* */ }
  const a = c.indexOf("{"), b = c.lastIndexOf("}");
  try { return a >= 0 ? JSON.parse(c.slice(a, b + 1)) : null; } catch { return null; }
};

const asText = (x: any) => typeof x === "string" ? x : Object.values(x ?? {}).join(" — ");

export default function SummaryLiveMonitor() {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Item | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase.from("batch_generation_items")
        .select("id, subject, topic, subtopic, status, prompt, output, error_message, started_at, updated_at")
        .eq("item_type", "summary").not("started_at", "is", null)
        .order("started_at", { ascending: false }).limit(15);
      if (alive) setItems((data ?? []) as Item[]);
    };
    load();
    const poll = setInterval(load, 2000);
    const clock = setInterval(() => tick((n) => n + 1), 1000);
    return () => { alive = false; clearInterval(poll); clearInterval(clock); };
  }, []);

  const current = useMemo(() => items.find((i) => i.id === selectedId) ?? items[0], [items, selectedId]);
  const out = parse(current?.output ?? null);
  const elapsed = current?.started_at ? Math.round(((current.status === "running" ? Date.now() : Date.parse(current.updated_at)) - Date.parse(current.started_at)) / 1000) : 0;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary animate-pulse" /> Live writer
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!current ? (
          <p className="text-sm text-muted-foreground">Nothing written yet. Press “Start autopilot” above.</p>
        ) : (
          <>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={current.status === "running" ? "default" : current.status === "failed" ? "destructive" : "secondary"}>
                {current.status === "running" && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}{current.status}
              </Badge>
              <span className="text-sm font-medium">{current.subject}</span>
              <span className="text-xs text-muted-foreground truncate">{current.topic} › {current.subtopic}</span>
              <span className="text-xs text-muted-foreground ml-auto">{elapsed}s</span>
            </div>
            {current.error_message && <p className="text-xs text-destructive">{current.error_message}</p>}

            <Tabs defaultValue="student">
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="student">Student view</TabsTrigger>
                <TabsTrigger value="prompt">Prompt sent</TabsTrigger>
                <TabsTrigger value="raw">AI reply</TabsTrigger>
              </TabsList>

              <TabsContent value="student" className="mt-3">
                {current.status === "running" ? (
                  <div className="rounded-xl bg-muted/50 p-6 text-center text-sm text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" /> The AI is writing this summary…
                  </div>
                ) : !out ? (
                  <p className="text-sm text-muted-foreground">No readable reply for this one.</p>
                ) : (
                  <div className="rounded-2xl border bg-card p-5 space-y-3 text-center">
                    <h3 className="text-lg font-heading font-bold">{out.title || current.subtopic}</h3>
                    {out.hook && <p className="text-sm text-muted-foreground">{out.hook}</p>}
                    {current.status === "completed" ? (
                      <Button onClick={() => setPreview(current)}><Eye className="h-4 w-4 mr-1" /> Open student view (exactly as students see it)</Button>
                    ) : <p className="text-xs text-muted-foreground">Only saved summaries can be opened in the student view.</p>}
                  </div>
                )}
              </TabsContent>
              <TabsContent value="prompt" className="mt-3">
                <div className="rounded-xl bg-muted/50 p-4 max-h-[28rem] overflow-auto text-sm leading-relaxed whitespace-pre-wrap font-sans">
                  {(current.prompt ?? "").split("Reply with ONLY a JSON object")[0].trim() || "No prompt recorded."}
                  {current.prompt?.includes("Reply with ONLY") && (
                    <details className="mt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Show the answer layout the AI must follow</summary>
                      <pre className="mt-2 whitespace-pre-wrap">{"Reply with ONLY a JSON object" + current.prompt.split("Reply with ONLY a JSON object")[1]}</pre></details>
                  )}
                </div>
              </TabsContent>
              <TabsContent value="raw" className="mt-3">
                <pre className="text-xs whitespace-pre-wrap rounded-xl bg-muted/50 p-3 max-h-96 overflow-auto">
                  {current.output ? (out ? JSON.stringify(out, null, 2) : current.output) : "Waiting for the AI to reply…"}
                </pre>
              </TabsContent>
            </Tabs>

            <div>
              <div className="text-xs font-semibold mb-1">Recent</div>
              <div className="flex flex-wrap gap-1">
                {items.map((i) => (
                  <button key={i.id} onClick={() => setSelectedId(i.id)}
                    className={`text-[11px] px-2 py-1 rounded-full border ${i.id === current.id ? "bg-primary text-primary-foreground" : "bg-muted/50"}`}>
                    {i.status === "running" ? "● " : i.status === "failed" ? "✕ " : "✓ "}{i.subject}: {i.subtopic}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
      {preview && (() => {
        const k = findKeys(preview.subject, preview.topic);
        return (
          <InteractiveSummary subject={preview.subject} topic={preview.topic} chapterName={preview.subtopic}
            subjectKey={k.subjectKey} topicId={k.topicId} onClose={() => setPreview(null)} onPractice={() => setPreview(null)} />
        );
      })()}
    </Card>
  );
}
