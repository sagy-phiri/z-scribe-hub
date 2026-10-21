import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Circle, Loader2, RotateCcw, AlertTriangle, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import StudentText from "@/components/StudentText";

type Result = { awarded: number; max: number; matched: string[]; missing: string[]; feedback: string; modelAnswer: string | null };

/** Public demo question marked by the app's real AI examiner. Answers are not saved. */
const TryQuestion = ({ onStart }: { onStart: () => void }) => {
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mark = async () => {
    setLoading(true); setError(null);
    const { data, error: err } = await supabase.functions.invoke("mark-assessment", { body: { demo: true, answer } });
    setLoading(false);
    if (err || !data?.ok) {
      let msg = "The AI examiner couldn't mark this right now. Please try again in a minute.";
      try { const b = await (err as any)?.context?.json?.(); if (b?.error) msg = b.error; } catch { /* keep default */ }
      if (data?.error) msg = data.error;
      setError(msg); return;
    }
    setResult(data as Result);
  };
  const reset = () => { setAnswer(""); setResult(null); setError(null); };

  return (
    <div className="rounded-3xl border border-border/50 bg-card/70 p-6 shadow-xl backdrop-blur md:p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Biology · Animal Nutrition · 2 marks</p>
      <p className="mt-2 font-heading text-xl font-bold">Define the term <em>digestion</em>.</p>
      <Textarea value={answer} onChange={(e) => setAnswer(e.target.value.slice(0, 600))}
        disabled={loading || !!result} placeholder="Type your answer in your own words…"
        className="mt-4 min-h-[96px]" aria-label="Your answer" />
      <p className="mt-2 text-[11px] text-muted-foreground">Marked by the same AI examiner used in the app. Your answer isn't saved.</p>

      {!result && (
        <Button className="mt-4" onClick={mark} disabled={loading || answer.trim().length < 3}>
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> The AI examiner is marking…</> : "Mark my answer"}
        </Button>
      )}
      {error && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}

      {result && (
        <div className="mt-5 space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" /> AI examiner result: <span className="text-primary">{result.awarded}/{result.max}</span>
          </p>
          {result.matched.map((p) => (
            <div key={"m" + p} className="flex items-start gap-2 rounded-xl bg-stat-green/10 p-3 text-sm">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-stat-green" /> <span><b>Credited:</b> {p}</span>
            </div>
          ))}
          {result.missing.map((p) => (
            <div key={"x" + p} className="flex items-start gap-2 rounded-xl bg-secondary/50 p-3 text-sm">
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> <span><b>Missing:</b> {p}</span>
            </div>
          ))}
          <div className="rounded-xl bg-primary/10 p-3 text-sm"><StudentText>{result.feedback}</StudentText></div>
          {result.modelAnswer && <p className="text-xs text-muted-foreground"><b>Model answer:</b> {result.modelAnswer}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onStart}>Practise this subtopic free</Button>
            <Button variant="ghost" onClick={reset}><RotateCcw className="h-4 w-4" /> Try again</Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TryQuestion;
