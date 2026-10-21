import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Circle, RotateCcw } from "lucide-react";

const MARK_POINTS = [
  { id: "break", label: "Large / insoluble food molecules are broken down", keys: ["break", "broken", "large", "insoluble", "big"] },
  { id: "small", label: "…into small, soluble molecules that can be absorbed", keys: ["small", "soluble", "absorb"] },
];

/** Sample question with a self-check mark scheme. Runs in the browser only — no account needed. */
const TryQuestion = ({ onStart }: { onStart: () => void }) => {
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const reveal = () => {
    const a = answer.toLowerCase();
    setTicked(Object.fromEntries(MARK_POINTS.map((p) => [p.id, p.keys.some((k) => a.includes(k))])));
    setRevealed(true);
  };
  const score = Object.values(ticked).filter(Boolean).length;

  return (
    <div className="rounded-3xl border border-border/50 bg-card/70 p-6 shadow-xl backdrop-blur md:p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Biology · Animal Nutrition · 2 marks</p>
      <p className="mt-2 font-heading text-xl font-bold">Define the term <em>digestion</em>.</p>
      <Textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        disabled={revealed}
        placeholder="Type your answer in your own words…"
        className="mt-4 min-h-[96px]"
        aria-label="Your answer"
      />
      {!revealed ? (
        <Button className="mt-4" onClick={reveal} disabled={answer.trim().length < 3}>Check against mark scheme</Button>
      ) : (
        <div className="mt-5 space-y-3">
          <p className="text-sm font-semibold">Mark scheme — tap a point to adjust your self-check</p>
          {MARK_POINTS.map((p) => (
            <button key={p.id} type="button"
              onClick={() => setTicked((t) => ({ ...t, [p.id]: !t[p.id] }))}
              className="flex w-full items-start gap-2 rounded-xl bg-secondary/50 p-3 text-left text-sm">
              {ticked[p.id] ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-stat-green" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
              {p.label}
            </button>
          ))}
          <p className="text-sm">Self-check: <b>{score}/2</b>. Wording doesn't need to match — examiners credit the meaning.</p>
          <p className="rounded-xl bg-primary/10 p-3 text-xs text-primary">
            This demo is a simple keyword self-check in your browser. Inside Z-Scribe, your answers are marked by the AI
            examiner with written feedback on what earned or lost each mark.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onStart}>Practise this subtopic free</Button>
            <Button variant="ghost" onClick={() => { setAnswer(""); setRevealed(false); setTicked({}); }}>
              <RotateCcw className="h-4 w-4" /> Try again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TryQuestion;
