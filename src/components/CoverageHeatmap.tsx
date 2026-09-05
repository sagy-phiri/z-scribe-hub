import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Row = {
  subject: string;
  topic_id: string;
  subtopic: string | null;
  objectives_count: number;
  assessments_count: number;
  approved_count: number;
  avg_coverage: number;
  avg_success_rate: number;
  avg_qa_score: number;
};

const heatColor = (v: number) => {
  // 0 = red-ish, 1 = green-ish. Uses semantic tokens with alpha.
  const clamped = Math.max(0, Math.min(1, v));
  const hue = Math.round(clamped * 130); // 0 red → 130 green
  return `hsl(${hue} 70% 50% / ${0.15 + clamped * 0.45})`;
};

export default function CoverageHeatmap({ selectedSubject }: { selectedSubject?: string }) {
  const [subject, setSubject] = useState<string>(selectedSubject || "biology");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [subjects, setSubjects] = useState<string[]>([]);

  useEffect(() => {
    if (selectedSubject) setSubject(selectedSubject);
  }, [selectedSubject]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("syllabus_content_points").select("subject_key");
      const uniq = Array.from(new Set((data ?? []).map((r: any) => r.subject_key))).sort();
      setSubjects(uniq);
      if (!selectedSubject && uniq.length && !uniq.includes(subject)) setSubject(uniq[0]);
    })();
  }, [selectedSubject, subject]);

  useEffect(() => {
    if (!subject) return;
    setLoading(true);
    (async () => {
      const { data } = await supabase.rpc("get_coverage_heatmap", { p_subject: subject });
      setRows((data ?? []) as Row[]);
      setLoading(false);
    })();
  }, [subject]);

  const byTopic = useMemo(() => {
    const map = new Map<string, Row[]>();
    rows.forEach((r) => {
      const arr = map.get(r.topic_id) ?? [];
      arr.push(r);
      map.set(r.topic_id, arr);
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
              {subjects.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>}
          {selectedSubject && <div className="text-sm font-medium">{selectedSubject}</div>}
          {loading && <span className="text-xs text-muted-foreground">Loading…</span>}
          <div className="ml-auto text-xs text-muted-foreground flex items-center gap-2">
            <span>Low</span>
            <div className="h-2 w-24 rounded" style={{ background: "linear-gradient(to right, hsl(0 70% 50% / 0.4), hsl(65 70% 50% / 0.5), hsl(130 70% 50% / 0.6))" }} />
            <span>High coverage</span>
          </div>
        </div>

        {byTopic.length === 0 && !loading && (
          <div className="text-sm text-muted-foreground p-6 text-center">No syllabus content points yet for this subject.</div>
        )}

        <div className="space-y-4">
          {byTopic.map(([topic, items]) => {
            const totalObj = items.reduce((a, b) => a + b.objectives_count, 0);
            const totalApproved = items.reduce((a, b) => a + b.approved_count, 0);
            const avgCov = items.reduce((a, b) => a + Number(b.avg_coverage), 0) / items.length;
            return (
              <div key={topic}>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-semibold truncate">{topic}</div>
                  <div className="text-xs text-muted-foreground flex gap-2">
                    <Badge variant="outline">{totalObj} obj</Badge>
                    <Badge variant="outline">{totalApproved} approved</Badge>
                    <Badge variant="outline">{(avgCov * 100).toFixed(0)}% cov</Badge>
                  </div>
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
                  {items.map((r, i) => (
                    <div
                      key={i}
                      className="rounded-md border p-2 text-xs transition-transform hover:scale-[1.02]"
                      style={{ background: heatColor(Number(r.avg_coverage)) }}
                      title={`Success: ${(r.avg_success_rate * 100).toFixed(0)}% · QA: ${(r.avg_qa_score * 100).toFixed(0)}%`}
                    >
                      <div className="font-medium truncate">{r.subtopic ?? "—"}</div>
                      <div className="mt-1 flex justify-between text-[10px] opacity-80">
                        <span>{r.approved_count}/{r.objectives_count}</span>
                        <span>{(Number(r.avg_coverage) * 100).toFixed(0)}%</span>
                      </div>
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
