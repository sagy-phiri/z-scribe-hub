import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { EXAMINER_SUBJECTS, seedSubject } from "@/lib/seedSyllabus";

export default function SeedAllSubjectsCard() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [summary, setSummary] = useState<string | null>(null);

  const subjectKeys = EXAMINER_SUBJECTS.map((s) => s.key);

  const seedAll = async () => {
    setBusy(true);
    setDone(0);
    setSummary(null);
    let inserted = 0;
    try {
      for (const key of subjectKeys) {
        inserted += await seedSubject(key);
        setDone((d) => d + 1);
      }
      setSummary(`${inserted} new objectives added. Existing ones were kept.`);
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
