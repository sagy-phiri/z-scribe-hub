import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Award, ChevronRight, ChevronLeft, SkipForward } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PracticePartCard, PracticeScenario } from "@/components/PracticePartCard";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import QuestionFigure from "@/components/QuestionFigure";
import StudentText from "@/components/StudentText";
import { useQueryClient } from "@tanstack/react-query";
import { recordAttempt } from "@/services/attempts";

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
  const queryClient = useQueryClient();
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

  const assessment = assessments[idx];

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setAnswers({});
      setResults(null);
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
        const attempt = await recordAttempt({
          source: "assessment",
          questionRef: assessment.id,
          subjectKey,
          topicId,
          subtopic,
          marksAwarded: data.awardedTotal,
          marksMax: data.maxTotal,
          isCorrect: data.percent >= 60,
          answer: JSON.stringify(answers),
          feedback: data.parts || {},
        });
        if (attempt?.xp_gained) toast.success(`+${attempt.xp_gained} XP`);
        queryClient.invalidateQueries({ queryKey: ["progress"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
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
        <PracticeScenario>{assessment.scenario}</PracticeScenario>
      )}

      {/* Parts */}
      <div className="space-y-3">
        {parts.map((p) => {
          const r = results?.parts[p.id];
          return <PracticePartCard key={p.id} part={p} result={r} answer={answers[p.id] || ""}
            onAnswerChange={value => setAnswers(a => ({ ...a, [p.id]: value }))} disabled={!!results} />;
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
