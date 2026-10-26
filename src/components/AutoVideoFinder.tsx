import { useEffect, useRef, useState } from "react";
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
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; stopRef.current = true; }; }, []);

  const run = async () => {
    if (!subject) return toast.error("Pick a subject first.");
    stopRef.current = false;
    setRunning(true); setAdded(0); setLog([]); setRemaining(null);
    let total = 0;
    let left = 0;
    const attempted = new Set<string>();
    try {
      for (let i = 0; i < 600 && !stopRef.current; i++) {
        const { data, error } = await supabase.functions.invoke("find-videos", {
          body: { subject_key: subject, subject_name: subjects[subject]?.name, per_subtopic: Number(perSubtopic), batch: 1, attempted: [...attempted] },
        });
        if (error || data?.error) throw new Error(data?.error || "Video search failed. Please try again.");
        if (!mounted.current) return;
        if (!Array.isArray(data?.processed) || !Number.isFinite(data?.added) || !Number.isFinite(data?.remaining)) {
          throw new Error("The video search returned an incomplete result. Please retry.");
        }
        total += data.added;
        left = data.remaining;
        setAdded(total);
        setRemaining(left);
        for (const item of data.processed) if (item.key) attempted.add(item.key);
        setLog((l) => [...data.processed.map((p: { subtopic: string; added: number; warning?: string }) => `${p.subtopic}: +${p.added}${p.warning ? ` · ${p.warning}` : ""}`), ...l].slice(0, 40));
        onDone?.();
        if (!data.processed.length || left === 0) break;
      }
      if (stopRef.current) toast.info(`Search stopped. ${total} videos added.`);
      else if (left > 0) toast.info(`${total} videos added. ${left} subtopics still need matching clips; retry later.`);
      else toast.success(`Added ${total} new videos`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      if (mounted.current) setRunning(false);
    }
  };

  return (
    <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-sm space-y-3">
      <div>
        <h3 className="text-lg font-heading font-bold text-foreground">Auto-find videos</h3>
        <p className="text-sm text-muted-foreground">
          Finds subtopic videos and verifies YouTube metadata before adding them.
        </p>
      </div>
      {subject === "mathematics" && <p className="text-sm text-muted-foreground">Sources: Cognito IGCSE Maths · IGCSE Study Buddy</p>}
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
