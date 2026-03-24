import { useState, useEffect } from "react";
import { X, ChevronRight, Award, AlertCircle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface Question {
  id: string;
  question_text: string;
  marks: number;
  marking_scheme: string[];
  examiner_notes: string | null;
  paper_reference: string | null;
  difficulty: string;
}

interface PracticeModalProps {
  subjectKey: string;
  topicId: string;
  subtopic: string;
  onClose: () => void;
}

const PracticeModal = ({ subjectKey, topicId, subtopic, onClose }: PracticeModalProps) => {
  const { user } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<{
    pointsAwarded: number;
    feedback: string;
    improvementTips: string;
    correct: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    loadQuestions();
  }, [subjectKey, topicId, subtopic]);

  const loadQuestions = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("practice_questions")
      .select("*")
      .eq("subject_key", subjectKey)
      .eq("topic_id", topicId)
      .eq("subtopic", subtopic)
      .order("difficulty");

    if (error) {
      toast.error("Failed to load questions");
      setLoading(false);
      return;
    }

    if (!data || data.length === 0) {
      try {
        const { data: genData, error: genErr } = await supabase.functions.invoke("generate-questions", {
          body: { subjectKey, topicId, subtopic },
        });
        if (genErr) throw genErr;
        setQuestions(genData.questions || []);
      } catch {
        toast.error("Failed to generate questions");
      }
    } else {
      setQuestions(data);
    }
    setLoading(false);
  };

  const checkAnswer = async () => {
    if (!answer.trim()) return;
    const q = questions[currentIdx];
    setChecking(true);

    try {
      const { data, error } = await supabase.functions.invoke("check-answer", {
        body: {
          question: q.question_text,
          markingScheme: q.marking_scheme,
          studentAnswer: answer,
          maxMarks: q.marks,
        },
      });

      if (error) throw error;
      setFeedback(data);

      if (user) {
        await supabase.from("answer_history").insert({
          user_id: user.id,
          question_id: q.id,
          answer_text: answer,
          is_correct: data.correct,
          points_awarded: data.pointsAwarded,
          feedback: data.feedback,
        });

        await (supabase.rpc as any)("upsert_student_progress", {
          p_user_id: user.id,
          p_subject_key: subjectKey,
          p_topic_id: topicId,
          p_subtopic: subtopic,
          p_correct: data.correct,
        });
      }
    } catch {
      toast.error("Failed to check answer");
    } finally {
      setChecking(false);
    }
  };

  const nextQuestion = () => {
    setCurrentIdx((prev) => Math.min(prev + 1, questions.length - 1));
    setAnswer("");
    setFeedback(null);
  };

  const q = questions[currentIdx];

  const difficultyConfig = {
    easy: { bg: "bg-accent/10", text: "text-accent", label: "Easy" },
    medium: { bg: "bg-stat-amber/10", text: "text-stat-amber", label: "Medium" },
    hard: { bg: "bg-destructive/10", text: "text-destructive", label: "Hard" },
  };

  const diff = difficultyConfig[(q?.difficulty as keyof typeof difficultyConfig)] || difficultyConfig.medium;

  return (
    <div className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-stat-purple/10 via-primary/5 to-stat-blue/10 px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-stat-purple/10 rounded-lg p-2">
              <Award className="h-5 w-5 text-stat-purple" />
            </div>
            <div>
              <h3 className="text-lg font-heading font-bold text-card-foreground">Practice Questions</h3>
              <p className="text-xs text-muted-foreground">{subtopic}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary p-1.5">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 px-6 py-4">
          {loading && (
            <div className="flex flex-col items-center py-12">
              <div className="relative">
                <div className="h-12 w-12 border-4 border-primary/20 rounded-full" />
                <div className="h-12 w-12 border-4 border-primary border-t-transparent rounded-full animate-spin absolute inset-0" />
              </div>
              <p className="mt-4 text-muted-foreground text-sm">Loading questions...</p>
            </div>
          )}

          {!loading && questions.length === 0 && (
            <div className="text-center py-12">
              <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No questions available for this subtopic yet.</p>
            </div>
          )}

          {!loading && q && (
            <div className="space-y-4">
              {/* Question counter & badges */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="bg-secondary text-foreground text-xs font-bold px-3 py-1 rounded-full">
                    Q{currentIdx + 1}/{questions.length}
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${diff.bg} ${diff.text}`}>
                    {diff.label}
                  </span>
                  <span className="px-2.5 py-1 text-xs font-semibold bg-primary/10 text-primary rounded-full">
                    {q.marks} mark{q.marks !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>

              {/* Paper reference */}
              {q.paper_reference && (
                <div className="bg-stat-blue/5 border border-stat-blue/20 rounded-lg px-3 py-2 flex items-center gap-2">
                  <span className="text-stat-blue text-xs">📄</span>
                  <p className="text-xs text-stat-blue font-medium">{q.paper_reference}</p>
                </div>
              )}

              {/* Question */}
              <div className="bg-secondary/50 p-5 rounded-xl border border-border">
                <p className="text-card-foreground leading-relaxed font-medium">{q.question_text}</p>
              </div>

              {/* Answer area */}
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your answer here..."
                className="w-full p-4 border border-input rounded-xl bg-background text-foreground min-h-[120px] resize-y focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                disabled={!!feedback}
              />

              {!feedback ? (
                <Button onClick={checkAnswer} disabled={checking || !answer.trim()} className="w-full">
                  {checking ? "Checking..." : "Submit Answer"}
                </Button>
              ) : (
                <div className="space-y-3">
                  <div className={`p-4 rounded-xl border ${feedback.correct ? "bg-accent/5 border-accent/20" : "bg-destructive/5 border-destructive/20"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {feedback.correct ? (
                          <CheckCircle2 className="h-5 w-5 text-accent" />
                        ) : (
                          <AlertCircle className="h-5 w-5 text-destructive" />
                        )}
                        <span className={`font-heading font-bold ${feedback.correct ? "text-accent" : "text-destructive"}`}>
                          {feedback.correct ? "Correct!" : "Not quite"}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded">
                        {feedback.pointsAwarded}/{q.marks}
                      </span>
                    </div>
                    <p className="text-sm text-card-foreground">{feedback.feedback}</p>
                    {feedback.improvementTips && (
                      <p className="text-sm text-primary mt-2 flex items-start gap-1.5">
                        <span className="shrink-0">💡</span> {feedback.improvementTips}
                      </p>
                    )}
                  </div>

                  {q.examiner_notes && (
                    <details className="text-sm text-muted-foreground bg-secondary/30 rounded-lg">
                      <summary className="cursor-pointer hover:text-foreground font-medium px-4 py-2.5">📋 Examiner Notes</summary>
                      <p className="px-4 pb-3 border-l-2 border-primary/20 ml-4">{q.examiner_notes}</p>
                    </details>
                  )}

                  <div className="flex gap-2">
                    {currentIdx < questions.length - 1 && (
                      <Button onClick={nextQuestion} className="flex-1 gap-1">
                        Next Question <ChevronRight className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="outline" onClick={onClose}>Done</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-6 py-2 bg-secondary/20 shrink-0">
          <p className="text-[10px] text-muted-foreground text-center">
            BY RETHABILE PHIRI • Z-scribe LGCSE Study Hub
          </p>
        </div>
      </div>
    </div>
  );
};

export default PracticeModal;
