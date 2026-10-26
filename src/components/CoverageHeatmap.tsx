import { useCallback, useEffect, useMemo, useState } from "react";
import { useExaminerLiveRefresh } from "@/hooks/useExaminerLiveRefresh";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import SeedObjectivesEmpty from "@/components/SeedObjectivesEmpty";
import { EXAMINER_SUBJECTS, subjectName } from "@/lib/seedSyllabus";

type Row = {
  subject: string;
  topic_id: string;
  subtopic: string | null;
  objectives_count: number;
  assessments_count: number;
  approved_count: number;
  avg_coverage: number;
  questions_count: number;
  target_count: number;
  avg_success_rate?: number;
  avg_qa_score?: number;
};

const heatColor = (v: number) => {
  // 0 = red-ish, 1 = green-ish. Uses semantic tokens with alpha.
  const clamped = Math.max(0, Math.min(1, v));
  const hue = Math.round(clamped * 130); // 0 red → 130 green
  return `hsl(${hue} 70% 50% / ${0.15 + clamped * 0.45})`;
};

export default function CoverageHeatmap({ selectedSubject }: { selectedSubject?: string }) {
  const [subject, setSubject] = useState<string>(selectedSubject || "__ALL__");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyTopic, setBusyTopic] = useState<string | null>(null);

  const generateForTopic = async (topic: string, topicSubject: string) => {
    setBusyTopic(topic);
    try {
      const { data, error } = await supabase.functions.invoke("autonomous-orchestrator", { body: { subject: topicSubject, topic } });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data.error ?? "Generation failed");
      if (data?.skipped) toast.warning(`Not started: ${data.reason ?? data.skipped}`);
      else toast.success(`Queued generation for ${topic}. New questions appear as they pass checks.`);
      setReloadKey((k) => k + 1);
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't start generation. Try again shortly.");
    } finally {
      setBusyTopic(null);
    }
  };

  useEffect(() => { setSubject(selectedSubject || "__ALL__"); }, [selectedSubject]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_question_heatmap", { p_subject: subject === "__ALL__" ? undefined : subject });
    if (error) setLoadError("Question counts couldn't update. Retrying shortly.");
    else { setRows((data ?? []) as unknown as Row[]); setLoadError(null); }
    setLoading(false);
  }, [subject]);
  useExaminerLiveRefresh(load);
  useEffect(() => { setLoading(true); void load(); }, [load, reloadKey]);

  const byTopic = useMemo(() => {
    const map = new Map<string, Row[]>();
    rows.forEach((r) => {
      const arr = map.get(`${r.subject}::${r.topic_id}`) ?? [];
      arr.push(r);
      map.set(`${r.subject}::${r.topic_id}`, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  return (
    <Card>
      <CardContent className="p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          {!selectedSubject && <div className="text-sm font-medium">Subject</div>}
          {!selectedSubject && <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger className="w-56 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__ALL__">All subjects</SelectItem>
              {EXAMINER_SUBJECTS.map((s) => (
                <SelectItem key={s.key} value={s.key}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>}
          {selectedSubject && <div className="text-sm font-medium">{subjectName(selectedSubject)}</div>}
          {loadError && <span className="text-xs text-destructive">{loadError}</span>}
          {loading && <span className="text-xs text-muted-foreground">Loading…</span>}
          <div className="ml-auto text-xs text-muted-foreground flex items-center gap-2">
            <span>Low</span>
            <div className="h-2 w-24 rounded" style={{ background: "linear-gradient(to right, hsl(0 70% 50% / 0.4), hsl(65 70% 50% / 0.5), hsl(130 70% 50% / 0.6))" }} />
            <span>High coverage</span>
          </div>
        </div>

        {byTopic.length === 0 && !loading && !loadError && subject !== "__ALL__" && (
          <SeedObjectivesEmpty subject={subject} onSeeded={() => setReloadKey((k) => k + 1)} />
        )}

        <div className="space-y-4">
          {byTopic.map(([topicKey, items]) => {
            const topic = items[0].topic_id;
            const topicSubject = items[0].subject;
            const questions = items.reduce((sum, r) => sum + r.questions_count, 0);
            const target = items.reduce((sum, r) => sum + r.target_count, 0);
            const totalObj = items.reduce((a, b) => a + b.objectives_count, 0);
            const totalApproved = items.reduce((a, b) => a + b.approved_count, 0);
            const avgCov = items.reduce((a, b) => a + Number(b.avg_coverage), 0) / items.length;
            return (
              <div key={topicKey}>
                <div className="flex flex-wrap gap-2 items-center justify-between mb-2">
                  <div className="text-sm font-semibold truncate">{subject === "__ALL__" ? `${subjectName(topicSubject)} · ` : ""}{topic}</div>
                  <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{totalObj} obj</Badge>
                    <Badge variant="outline">{questions}/{target} questions</Badge>
                    <Badge variant="outline">{(avgCov * 100).toFixed(0)}% cov</Badge>
                    <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={busyTopic !== null} onClick={() => generateForTopic(topic, topicSubject)}>
                      {busyTopic === topic ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      <span className="ml-1">Generate for this topic</span>
                    </Button>
                  </div>
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
                  {items.map((r, i) => (
                    <div
                      key={i}
                      className="rounded-md border p-2 text-xs transition-transform hover:scale-[1.02]"
                      style={{ background: heatColor(Number(r.avg_coverage)) }}
                      title={`${r.questions_count} questions · target ${r.target_count} · ${r.approved_count} approved sets`}
                    >
                      <div className="font-medium truncate">{r.subtopic ?? "—"}</div>
                      <div className="mt-1 flex justify-between text-[10px] opacity-80">
                        <span>{r.questions_count}/{r.target_count} questions</span>
                        <span>{(Number(r.avg_coverage) * 100).toFixed(0)}%</span>
                      </div>
                      {Number(r.avg_coverage) < 0.34 && (
                        <Button variant="ghost" size="sm"
                          type="button"
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium underline-offset-2 hover:underline disabled:opacity-50"
                          disabled={busyTopic !== null}
                          onClick={() => generateForTopic(topic, topicSubject)}
                        >
                          <Sparkles className="w-3 h-3" /> Generate
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
