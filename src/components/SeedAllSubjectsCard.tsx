import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { subjects } from "@/data/subjects";

type ContentPointRow = {
  subject_key: string;
  topic_id: string;
  subtopic: string;
  code: string;
  content_point_text: string;
  objective_text: string;
  sort_order: number;
  is_active: boolean;
  coverage_target: number;
};

const buildRows = (subjectKey: string): ContentPointRow[] => {
  const subject = subjects[subjectKey];
  if (!subject) return [];
  const rows: ContentPointRow[] = [];
  let order = 0;
  subject.topics.forEach((topic) => {
    topic.subtopics.forEach((subtopic, index) => {
      order += 1;
      rows.push({
        subject_key: subjectKey,
        topic_id: topic.id,
        subtopic,
        code: `${subjectKey}.${topic.id}.${index + 1}`,
        content_point_text: `${subject.name}: ${topic.name} — ${subtopic}`,
        objective_text: `${subject.name}: ${topic.name} — ${subtopic}`,
        sort_order: order,
        is_active: true,
        coverage_target: 3,
      });
    });
  });
  return rows;
};

export default function SeedAllSubjectsCard() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [summary, setSummary] = useState<string | null>(null);

  const subjectKeys = Object.keys(subjects);

  const seedAll = async () => {
    setBusy(true);
    setDone(0);
    setSummary(null);
    let inserted = 0;
    let skipped = 0;
    try {
      for (const key of subjectKeys) {
        const rows = buildRows(key);
        const { data: existing, error: readError } = await supabase
          .from("syllabus_content_points")
          .select("topic_id,subtopic")
          .eq("subject_key", key)
          .limit(5000);
        if (readError) throw readError;
        const seen = new Set(
          (existing ?? []).map((r: any) => `${r.topic_id}|${String(r.subtopic ?? "").toLowerCase()}`),
        );
        const missing = rows.filter((r) => !seen.has(`${r.topic_id}|${r.subtopic.toLowerCase()}`));
        skipped += rows.length - missing.length;
        for (let i = 0; i < missing.length; i += 200) {
          const batch = missing.slice(i, i + 200);
          const { error } = await supabase.from("syllabus_content_points").insert(batch);
          if (error) throw error;
          inserted += batch.length;
        }
        setDone((d) => d + 1);
      }
      setSummary(`${inserted} new objectives added, ${skipped} already present.`);
      toast.success(`All subjects ready — ${inserted} new objectives queued for generation.`);
    } catch (e: any) {
      toast.error(e.message ?? "Seeding failed");
    } finally {
      setBusy(false);
    }
  };

  const pct = subjectKeys.length ? Math.round((done / subjectKeys.length) * 100) : 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-4 h-4" /> Enable autonomous generation for every subject
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Creates syllabus objectives for all {subjectKeys.length} subjects from the app syllabus map, so the
          engine can generate questions for every subject the same way it does for Biology. Existing
          objectives are never duplicated.
        </p>
        {busy && <Progress value={pct} className="h-2" />}
        {summary && <div className="text-sm">{summary}</div>}
        <Button size="sm" onClick={seedAll} disabled={busy}>
          {busy ? `Preparing… ${done}/${subjectKeys.length}` : "Prepare all subjects"}
        </Button>
      </CardContent>
    </Card>
  );
}
