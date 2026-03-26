import { useState, useEffect } from "react";
import { X, ChevronRight, Award, AlertCircle, CheckCircle2, Zap, Flame, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
  const [sessionXP, setSessionXP] = useState(0);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);

  useEffect(() => {
    loadQuestions();
  }, [subjectKey, topicId, subtopic]);

  const loadQuestions = async () => {
    setLoading(true);
    
    // Get answered question IDs to exclude
    let answeredIds: string[] = [];
    if (user) {
      const { data: history } = await supabase
        .from("answer_history")
        .select("question_id")
        .eq("user_id", user.id);
      answeredIds = (history || []).map(h => h.question_id);
    }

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

    let available = (data || []).filter(q => !answeredIds.includes(q.id));

    if (available.length === 0 && (!data || data.length === 0)) {
      try {
        const { data: genData, error: genErr } = await supabase.functions.invoke("generate-questions", {
          body: { subjectKey, topicId, subtopic },
        });
        if (genErr) throw genErr;
        available = (genData.questions || []).filter((q: Question) => !answeredIds.includes(q.id));
      } catch {
        toast.error("Failed to generate questions");
      }
    } else if (available.length === 0) {
      // All answered — show them anyway with a note
      available = data || [];
      toast.info("You've answered all questions! Showing them again.");
    }

    setQuestions(available);
    setCurrentIdx(0);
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

      // XP and streak
      const earnedXP = data.correct ? q.marks * 10 : Math.floor(data.pointsAwarded * 3);
      setSessionXP(prev => prev + earnedXP);
      if (data.correct) {
        setSessionStreak(prev => prev + 1);
        setTotalCorrect(prev => prev + 1);
      } else {
        setSessionStreak(0);
      }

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
    if (currentIdx >= questions.length - 1) {
      // Auto-generate new set
      toast.success("🎉 Set complete! Loading new questions...");
      loadQuestions();
      return;
    }
    setCurrentIdx(prev => prev + 1);
    setAnswer("");
    setFeedback(null);
  };

  const resetQuestions = async () => {
    if (!user) return;
    // Delete answer history for this subtopic's questions
    const qIds = questions.map(q => q.id);
    for (const qId of qIds) {
      await supabase.from("answer_history").delete().eq("user_id", user.id).eq("question_id", qId);
    }
    toast.success("Questions reset!");
    setSessionXP(0);
    setSessionStreak(0);
    setTotalCorrect(0);
    loadQuestions();
  };

  const q = questions[currentIdx];
  const progressPercent = questions.length > 0 ? ((currentIdx + (feedback ? 1 : 0)) / questions.length) * 100 : 0;

  const diffConfig = {
    easy: { bg: "bg-stat-green/15", text: "text-stat-green", label: "Easy" },
    medium: { bg: "bg-stat-amber/15", text: "text-stat-amber", label: "Medium" },
    hard: { bg: "bg-destructive/15", text: "text-destructive", label: "Hard" },
  };
  const diff = diffConfig[(q?.difficulty as keyof typeof diffConfig)] || diffConfig.medium;

  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="glass rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col glow-primary">
        {/* Header with stats */}
        <div className="px-5 py-4 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-primary/20 to-glow-purple/20 rounded-xl p-2">
                <Award className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-heading font-bold text-card-foreground">{subtopic}</h3>
                <p className="text-[10px] text-muted-foreground">Practice Questions</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={resetQuestions} className="text-xs gap-1">
                <RotateCcw className="h-3 w-3" /> Reset
              </Button>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-secondary transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* XP bar and stats */}
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1 text-primary font-bold">
              <Zap className="h-3.5 w-3.5" /> {sessionXP} XP
            </div>
            <div className="flex items-center gap-1 text-stat-amber font-bold">
              <Flame className="h-3.5 w-3.5" /> {sessionStreak} streak
            </div>
            <div className="text-muted-foreground">
              {totalCorrect}/{currentIdx + (feedback ? 1 : 0)} correct
            </div>
          </div>
          <Progress value={progressPercent} className="h-1.5 mt-2" />
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 px-5 py-4">
          {loading && (
            <div className="flex flex-col items-center py-12">
              <div className="h-12 w-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
              <p className="mt-4 text-muted-foreground text-sm">Loading questions...</p>
            </div>
          )}

          {!loading && questions.length === 0 && (
            <div className="text-center py-12">
              <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No questions available yet.</p>
            </div>
          )}

          {!loading && q && (
            <div className="space-y-4 animate-fade-in" key={currentIdx}>
              {/* Question counter & badges */}
              <div className="flex items-center justify-between">
                <span className="bg-primary/10 text-primary text-xs font-bold px-3 py-1 rounded-full">
                  Q{currentIdx + 1}/{questions.length}
                </span>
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
                <div className="bg-stat-blue/10 border border-stat-blue/20 rounded-lg px-3 py-2">
                  <p className="text-xs text-stat-blue font-medium">📄 {q.paper_reference}</p>
                </div>
              )}

              {/* Question */}
              <div className="glass rounded-xl p-5">
                <p className="text-card-foreground leading-relaxed font-medium">{q.question_text}</p>
              </div>

              {/* Answer */}
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your answer here..."
                className="w-full p-4 border border-input rounded-xl bg-background text-foreground min-h-[100px] resize-y focus:outline-none focus:ring-2 focus:ring-ring text-sm transition-all"
                disabled={!!feedback}
              />

              {!feedback ? (
                <Button onClick={checkAnswer} disabled={checking || !answer.trim()} className="w-full gap-2 glow-primary">
                  {checking ? (
                    <>
                      <div className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      Checking...
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4" />
                      Submit Answer
                    </>
                  )}
                </Button>
              ) : (
                <div className="space-y-3 animate-fade-in">
                  {/* Feedback card */}
                  <div className={`glass rounded-xl p-4 border ${feedback.correct ? "border-stat-green/30" : "border-destructive/30"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {feedback.correct ? (
                          <CheckCircle2 className="h-5 w-5 text-stat-green" />
                        ) : (
                          <AlertCircle className="h-5 w-5 text-destructive" />
                        )}
                        <span className={`font-heading font-bold ${feedback.correct ? "text-stat-green" : "text-destructive"}`}>
                          {feedback.correct ? "Correct! 🎉" : "Not quite"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {feedback.correct && (
                          <span className="text-xs font-bold text-primary flex items-center gap-1">
                            <Zap className="h-3 w-3" /> +{q.marks * 10} XP
                          </span>
                        )}
                        <span className="text-sm font-bold text-muted-foreground bg-secondary px-2 py-0.5 rounded">
                          {feedback.pointsAwarded}/{q.marks}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-card-foreground">{feedback.feedback}</p>
                    {feedback.improvementTips && (
                      <p className="text-sm text-primary mt-2 flex items-start gap-1.5">
                        <span className="shrink-0">💡</span> {feedback.improvementTips}
                      </p>
                    )}
                  </div>

                  {/* Streak celebration */}
                  {sessionStreak >= 3 && feedback.correct && (
                    <div className="bg-gradient-to-r from-stat-amber/15 to-primary/15 rounded-xl px-4 py-3 text-center animate-slide-up">
                      <p className="text-sm font-bold text-stat-amber">
                        🔥 {sessionStreak} answer streak! Keep it up!
                      </p>
                    </div>
                  )}

                  {q.examiner_notes && (
                    <details className="text-sm text-muted-foreground glass rounded-lg">
                      <summary className="cursor-pointer hover:text-foreground font-medium px-4 py-2.5">📋 Examiner Notes</summary>
                      <p className="px-4 pb-3 border-l-2 border-primary/20 ml-4">{q.examiner_notes}</p>
                    </details>
                  )}

                  <div className="flex gap-2">
                    <Button onClick={nextQuestion} className="flex-1 gap-1">
                      {currentIdx >= questions.length - 1 ? "New Set" : "Next"} <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" onClick={onClose}>Done</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border/50 px-5 py-2 shrink-0">
          <p className="text-[10px] text-muted-foreground text-center">
            BY RETHABILE PHIRI • Z-scribe LGCSE Study Hub
          </p>
        </div>
      </div>
    </div>
  );
};

export default PracticeModal;
