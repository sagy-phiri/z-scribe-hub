import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Search, Square } from "lucide-react";
import { toast } from "sonner";

const AutoVideoFinder = ({ onDone }: { onDone?: () => void }) => {
  const [subject, setSubject] = useState<string>("");
  const [perSubtopic, setPerSubtopic] = useState("3");
  const [running, setRunning] = useState(false);
  const [added, setAdded] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const stopRef = useRef(false);

  const run = async () => {
    if (!subject) return toast.error("Pick a subject first.");
    stopRef.current = false;
    setRunning(true); setAdded(0); setLog([]); setRemaining(null);
    let total = 0;
    try {
      for (let i = 0; i < 60 && !stopRef.current; i++) {
        const { data, error } = await supabase.functions.invoke("find-videos", {
          body: { subject_key: subject, subject_name: subjects[subject]?.name, per_subtopic: Number(perSubtopic), batch: 4 },
        });
        if (error || data?.error) throw new Error(data?.error || "Video search failed. Please try again.");
        total += data.added;
        setAdded(total);
        setRemaining(data.remaining);
        setLog((l) => [...data.processed.map((p: any) => `${p.subtopic}: +${p.added}`), ...l].slice(0, 40));
        if (!data.processed.length || data.remaining === 0) break;
      }
      toast.success(`Added ${total} new videos`);
      onDone?.();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-sm space-y-3">
      <div>
        <h3 className="text-lg font-heading font-bold text-foreground">Auto-find videos</h3>
        <p className="text-sm text-muted-foreground">
          Searches YouTube for every subtopic that needs more clips, checks each one plays, and adds it.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select value={subject} onValueChange={setSubject} disabled={running}>
          <SelectTrigger className="w-56"><SelectValue placeholder="Choose subject" /></SelectTrigger>
          <SelectContent>
            {Object.entries(subjects).map(([k, s]: any) => (
              <SelectItem key={k} value={k}>{s.icon} {s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={perSubtopic} onValueChange={setPerSubtopic} disabled={running}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["2", "3", "4", "5"].map((n) => <SelectItem key={n} value={n}>{n} per subtopic</SelectItem>)}
          </SelectContent>
        </Select>
        {running ? (
          <Button variant="outline" onClick={() => (stopRef.current = true)}>
            <Square className="h-4 w-4 mr-2" /> Stop
          </Button>
        ) : (
          <Button onClick={run}><Search className="h-4 w-4 mr-2" /> Find videos</Button>
        )}
      </div>
      {(running || added > 0) && (
        <div className="rounded-2xl bg-secondary/40 p-3 text-sm space-y-1">
          <p className="font-medium text-foreground flex items-center gap-2">
            {running && <Loader2 className="h-4 w-4 animate-spin" />}
            {added} added{remaining !== null && ` · ${remaining} subtopics still to fill`}
          </p>
          <div className="max-h-32 overflow-y-auto text-xs text-muted-foreground">
            {log.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      )}
    </div>
  );
};

export default AutoVideoFinder;
