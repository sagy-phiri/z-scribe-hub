import { useLayoutEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import StudentText from "@/components/StudentText";

export type PracticePart = {
  id: string;
  part_label: string;
  order_index: number;
  command_word: string;
  question_text: string;
  marks: number;
  model_answer: string | null;
};

export type PracticePartResult = {
  awarded: number;
  max: number;
  status: "correct" | "partial" | "incorrect";
  matched: string[];
  missing: string[];
  modelAnswer: string | null;
  mistakes: string[];
  feedback: string;
};

export function PracticePartCard({ part: p, result: r, answer, onAnswerChange, disabled, maxLength, readOnly }: {
  part: PracticePart; result?: PracticePartResult; answer: string;
  onAnswerChange: (value: string) => void; disabled: boolean; maxLength?: number; readOnly?: boolean;
}) {
  const [showModel, setShowModel] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const t = taRef.current; if (!t) return; t.style.height = "auto"; t.style.height = `${t.scrollHeight + 2}px`; }, [answer]);
          const cfg = r
            ? {
                correct: { ring: "border-stat-green/40 bg-stat-green/5", text: "text-stat-green", Icon: CheckCircle2, label: "Correct" },
                partial: { ring: "border-stat-amber/40 bg-stat-amber/5", text: "text-stat-amber", Icon: AlertCircle, label: "Almost" },
                incorrect: { ring: "border-destructive/25 bg-destructive/5", text: "text-destructive", Icon: AlertCircle, label: "Missed" },
              }[r.status]
            : null;
          return (
            <div
              key={p.id}
              className={`rounded-2xl border px-4 py-3 space-y-2 transition ${
                cfg ? cfg.ring : "border-border/40 bg-card/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge className="rounded-full bg-primary/15 text-primary text-[11px]">
                    ({p.part_label})
                  </Badge>
                  <span className="text-[11px] uppercase text-muted-foreground tracking-wide">
                    {p.command_word}
                  </span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {p.marks} mark{p.marks !== 1 ? "s" : ""}
                </Badge>
              </div>

              <StudentText className="text-sm text-foreground font-medium">{p.question_text}</StudentText>

              <Textarea
                ref={taRef}
                readOnly={readOnly}
                aria-label={`Answer part (${p.part_label})`}
                maxLength={maxLength}
                value={answer}
                onChange={(e) => onAnswerChange(e.target.value)}
                placeholder={`Answer part (${p.part_label})…`}
                className={`rounded-xl resize-none overflow-hidden min-h-[80px] ${readOnly ? "text-foreground cursor-default" : ""}`}
                disabled={disabled && !readOnly}
              />

              {r && cfg && (
                <div className="pt-2 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`flex items-center gap-1 font-bold ${cfg.text}`}>
                      <cfg.Icon className="h-3.5 w-3.5" /> {cfg.label}
                    </span>
                    <span className="font-bold text-card-foreground bg-secondary px-2 py-0.5 rounded-full">
                      {r.awarded}/{r.max}
                    </span>
                  </div>
                  <StudentText className="text-muted-foreground">{r.feedback}</StudentText>
                  {r.matched.length > 0 && (
                    <div>
                      <div className="font-semibold text-stat-green mb-0.5">You got:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {r.matched.map((m, i) => (
                          <li key={i}><StudentText inline>{m}</StudentText></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {r.missing.length > 0 && (
                    <div>
                      <div className="font-semibold text-destructive mb-0.5">Missing:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {r.missing.map((m, i) => (
                          <li key={i}><StudentText inline>{m}</StudentText></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {r.modelAnswer && (
                    <div>
                      <Button variant="link" size="sm"
                        className="text-primary font-semibold underline underline-offset-2"
                        onClick={() =>
                          setShowModel(v => !v)
                        }
                      >
                        {showModel ? "Hide" : "Show"} model answer
                      </Button>
                      {showModel && (
                        <StudentText className="mt-1 rounded-lg bg-secondary/60 p-2">{r.modelAnswer}</StudentText>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
}

export function PracticeScenario({ children }: { children: string }) {
  return <div className="rounded-2xl bg-stat-blue/5 border border-stat-blue/20 px-4 py-3">
    <div className="flex items-center gap-1.5 mb-1.5">
      <Sparkles className="h-3.5 w-3.5 text-stat-blue" />
      <span className="text-[11px] font-semibold text-stat-blue uppercase tracking-wide">Scenario</span>
    </div>
    <StudentText className="text-sm text-foreground/90 leading-relaxed">{children}</StudentText>
  </div>;
}
