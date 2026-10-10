import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Award, ChevronRight, ChevronLeft, SkipForward, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import QuestionFigure from "@/components/QuestionFigure";
import StudentText from "@/components/StudentText";

interface AssessmentSessionProps {
  subjectKey: string;
  topicId: string;
  subtopic: string;
  assessments: any[]; // pre-fetched approved assessment_objects rows
  onExit: () => void;
}

type PartRow = {
  id: string;
  part_label: string;
  order_index: number;
  command_word: string;
  question_text: string;
  marks: number;
  model_answer: string | null;
};

type PartResult = {
  awarded: number;
  max: number;
  status: "correct" | "partial" | "incorrect";
  matched: string[];
  missing: string[];
  modelAnswer: string | null;
  mistakes: string[];
  feedback: string;
};

const AssessmentSession = ({ subjectKey, topicId, subtopic, assessments, onExit }: AssessmentSessionProps) => {
  const { user } = useAuth();
  const [idx, setIdx] = useState(0);
  const [parts, setParts] = useState<PartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<{
    awardedTotal: number;
    maxTotal: number;
    percent: number;
    parts: Record<string, PartResult>;
  } | null>(null);
  const [showModelFor, setShowModelFor] = useState<Record<string, boolean>>({});

  const assessment = assessments[idx];

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setAnswers({});
      setResults(null);
      setShowModelFor({});
      const { data } = await supabase
        .from("assessment_questions")
        .select("id, part_label, order_index, command_word, question_text, marks, model_answer")
        .eq("assessment_id", assessment.id)
        .order("order_index");
      if (!alive) return;
      setParts((data as PartRow[]) || []);
      setLoading(false);
    };
    if (assessment) load();
    return () => {
      alive = false;
    };
  }, [assessment?.id]);

  const totalMarks = useMemo(() => parts.reduce((s, p) => s + (p.marks || 0), 0), [parts]);
  const answeredCount = Object.values(answers).filter((v) => v.trim()).length;

  const submit = async () => {
    if (!parts.length) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("mark-assessment", {
        body: { assessmentId: assessment.id, answers },
      });
      if (error || !data?.ok) {
        toast.error("Marking failed — try again in a moment.");
        return;
      }
      setResults({
        awardedTotal: data.awardedTotal,
        maxTotal: data.maxTotal,
        percent: data.percent,
        parts: data.parts,
      });
      // record progress + attempt (feeds Phase 4 self-improvement loop)
      if (user) {
        const partScores: Record<string, { awarded: number; max: number }> = {};
        Object.entries(data.parts || {}).forEach(([id, p]: [string, any]) => {
          partScores[id] = { awarded: p.awarded, max: p.max };
        });
        await Promise.all([
          (supabase.rpc as any)("upsert_student_progress", {
            p_user_id: user.id,
            p_subject_key: subjectKey,
            p_topic_id: topicId,
            p_subtopic: subtopic,
            p_correct: data.percent >= 60,
          }),
          (supabase.rpc as any)("record_assessment_attempt", {
            p_assessment_id: assessment.id,
            p_awarded: data.awardedTotal,
            p_max: data.maxTotal,
            p_percent: data.percent,
            p_part_scores: partScores,
          }),
        ]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const nextAssessment = () => {
    if (idx >= assessments.length - 1) {
      toast.success("🎉 Set complete! Here's a fresh set.");
      onExit();
      return;
    }
    setIdx((n) => n + 1);
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Loading assessment…</div>;
  }

  return (
    <div className="space-y-4">
      {/* Prev / Skip navigation */}
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={idx === 0} onClick={() => setIdx((n) => Math.max(0, n - 1))} className="gap-1">
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <Button variant="ghost" size="sm" onClick={nextAssessment} className="gap-1 text-muted-foreground">
          {idx >= assessments.length - 1 ? "Finish set" : "Skip"} <SkipForward className="h-4 w-4" />
        </Button>
      </div>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <Badge className="rounded-full bg-primary/15 text-primary text-[11px] mb-1">
            Assessment {idx + 1}/{assessments.length}
          </Badge>
          <h4 className="font-heading font-bold text-card-foreground text-sm">
            {assessment?.title || "Structured question"}
          </h4>
        </div>
        <div className="flex gap-1.5">
          <Badge variant="outline" className="text-[11px]">
            {totalMarks} marks
          </Badge>
          <Badge variant="secondary" className="text-[11px] capitalize">
            {assessment?.difficulty || "medium"}
          </Badge>
        </div>
      </div>

      {assessment && (
        <QuestionFigure
          key={assessment.id}
          table="assessment_objects"
          id={assessment.id}
          text={[assessment.scenario, ...parts.map((p) => p.question_text)].join(" ")}
          existingUrl={(assessment as any).figure_image_url}
        />
      )}

      {/* Scenario stem */}
      {assessment?.scenario && (
        <div className="rounded-2xl bg-stat-blue/5 border border-stat-blue/20 px-4 py-3 max-h-[35vh] overflow-y-auto">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Sparkles className="h-3.5 w-3.5 text-stat-blue" />
            <span className="text-[11px] font-semibold text-stat-blue uppercase tracking-wide">
              Scenario
            </span>
          </div>
          <StudentText className="text-sm text-foreground/90 leading-relaxed">{assessment.scenario}</StudentText>
        </div>
      )}

      {/* Parts */}
      <div className="space-y-3">
        {parts.map((p) => {
          const r = results?.parts[p.id];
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
                value={answers[p.id] || ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [p.id]: e.target.value }))}
                placeholder={`Answer part (${p.part_label})…`}
                className="rounded-xl resize-y min-h-[80px]"
                disabled={!!results}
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
                      <button
                        className="text-primary font-semibold underline underline-offset-2"
                        onClick={() =>
                          setShowModelFor((s) => ({ ...s, [p.id]: !s[p.id] }))
                        }
                      >
                        {showModelFor[p.id] ? "Hide" : "Show"} model answer
                      </button>
                      {showModelFor[p.id] && (
                        <StudentText className="mt-1 rounded-lg bg-secondary/60 p-2">{r.modelAnswer}</StudentText>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Actions */}
      {!results ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{answeredCount}/{parts.length} parts answered</span>
            <span>{totalMarks} marks total</span>
          </div>
          <Progress value={(answeredCount / Math.max(parts.length, 1)) * 100} className="h-1.5" />
          <Button
            onClick={submit}
            disabled={submitting || answeredCount === 0}
            className="w-full gap-2"
          >
            <Award className="h-4 w-4" />
            {submitting ? "Marking…" : "Submit assessment"}
          </Button>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-heading font-bold text-primary">Overall</span>
            <span className="font-bold text-card-foreground">
              {results.awardedTotal}/{results.maxTotal} ({results.percent}%)
            </span>
          </div>
          {assessment?.revision_advice && (
            <p className="text-xs text-muted-foreground italic">
              💡 {assessment.revision_advice}
            </p>
          )}
          <Button onClick={nextAssessment} className="w-full gap-2">
            {idx >= assessments.length - 1 ? "Finish" : "Next assessment"}
            <ChevronRight className="h-4 w-4" />
          </Button>
        </motion.div>
      )}
    </div>
  );
};

export default AssessmentSession;
