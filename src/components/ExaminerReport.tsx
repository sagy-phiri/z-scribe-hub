import { useEffect, useState } from "react";
import { useExaminerLiveRefresh } from "@/hooks/useExaminerLiveRefresh";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import SeedObjectivesEmpty from "@/components/SeedObjectivesEmpty";
import { EXAMINER_SUBJECTS, subjectName } from "@/lib/seedSyllabus";

type Report = {
  subject: string;
  total_objectives: number;
  covered_objectives: number;
  assessments_total: number;
  assessments_approved: number;
  assessments_needs_revision: number;
  assessments_retired: number;
  avg_qa_score: number;
  avg_success_rate: number;
  total_attempts: number;
  hardest_subtopics: { topic: string; subtopic: string; success_rate: number; attempts: number }[];
  weakest_coverage: { topic_id: string; subtopic: string; coverage: number; approved: number }[];
  generated_at: string;
};

export default function ExaminerReport({ selectedSubject }: { selectedSubject?: string }) {
  const [subject, setSubject] = useState<string>(selectedSubject || "biology");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (selectedSubject) setSubject(selectedSubject);
  }, [selectedSubject]);

  useEffect(() => {
    if (!subject) return;
    setLoading(true);
    (async () => {
      const { data } = await supabase.rpc("get_examiner_report", { p_subject: subject });
      setReport(data as unknown as Report);
      setLoading(false);
    })();
  }, [subject, reloadKey]);

  useExaminerLiveRefresh(async () => {
    const { data, error } = await supabase.rpc("get_examiner_report", { p_subject: subject });
    if (!error && data) setReport(data as unknown as Report);
  });

  const stat = (label: string, value: string | number, sub?: string) => (
    <div className="rounded-lg border bg-card/50 p-3">
      <div className="text-[10px] uppercase text-muted-foreground tracking-wide">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );

  return (
    <Card>
      <CardContent className="p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          {!selectedSubject && <div className="text-sm font-medium">Subject</div>}
          {!selectedSubject && <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger className="w-56 h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              {EXAMINER_SUBJECTS.map((s) => <SelectItem key={s.key} value={s.key}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>}
          {selectedSubject && <div className="text-sm font-medium">{subjectName(selectedSubject)}</div>}
          {loading && <span className="text-xs text-muted-foreground">Loading…</span>}
        </div>

        {!loading && (!report || !report.total_objectives) && (
          <SeedObjectivesEmpty subject={subject} onSeeded={() => setReloadKey((k) => k + 1)} />
        )}

        {report && report.total_objectives > 0 && report.assessments_total === 0 && (
          <div className="text-xs text-muted-foreground rounded-lg border p-3">
            {report.total_objectives} objectives ready — no assessments generated yet. Use "Generate selected subject" to start.
          </div>
        )}

        {report && report.total_objectives > 0 && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {stat("Objectives", report.total_objectives, `${report.covered_objectives} covered`)}
              {stat("Assessments", report.assessments_total, `${report.assessments_approved} approved`)}
              {stat("Needs revision", report.assessments_needs_revision, `${report.assessments_retired} retired`)}
              {stat("Student attempts", report.total_attempts, `${(Number(report.avg_success_rate) * 100).toFixed(0)}% avg score`)}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="text-sm font-semibold mb-2">Hardest subtopics</div>
                <div className="space-y-1">
                  {(report.hardest_subtopics ?? []).length === 0 && (
                    <div className="text-xs text-muted-foreground">Not enough attempt data yet.</div>
                  )}
                  {(report.hardest_subtopics ?? []).map((r, i) => (
                    <div key={i} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                      <div className="truncate flex-1">
                        <div className="font-medium truncate">{r.subtopic}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{r.topic}</div>
                      </div>
                      <Badge variant="destructive" className="ml-2">{(r.success_rate * 100).toFixed(0)}%</Badge>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-sm font-semibold mb-2">Weakest coverage</div>
                <div className="space-y-1">
                  {(report.weakest_coverage ?? []).map((r, i) => (
                    <div key={i} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                      <div className="truncate flex-1">
                        <div className="font-medium truncate">{r.subtopic ?? "—"}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{r.topic_id}</div>
                      </div>
                      <Badge variant="secondary" className="ml-2">{r.approved} approved</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground text-right">Generated {new Date(report.generated_at).toLocaleString()}</div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
