import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { seedSubject, subjectName, OFFICIAL_SUBJECTS } from "@/lib/seedSyllabus";

export default function SeedObjectivesEmpty({ subject, onSeeded }: { subject: string; onSeeded: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const n = await seedSubject(subject);
      toast.success(n ? `${n} objectives added for ${subjectName(subject)}` : "Objectives already present");
      onSeeded();
    } catch (e: any) {
      toast.error(e.message ?? "Could not add objectives");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-dashed p-6 text-center space-y-3">
      <div className="text-sm font-medium">No syllabus objectives for {subjectName(subject)} yet</div>
      <p className="text-xs text-muted-foreground">
        {OFFICIAL_SUBJECTS.has(subject)
          ? "Load the exact objectives from the official ECoL syllabus so the engine can start generating."
          : "Load objectives from the app's topic map so the engine can start generating."}
      </p>
      <Button size="sm" onClick={run} disabled={busy}>
        <Sparkles className="w-4 h-4 mr-1" /> {busy ? "Adding…" : "Seed objectives"}
      </Button>
    </div>
  );
}
