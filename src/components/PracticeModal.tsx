import { useState, useEffect } from "react";
import { X } from "lucide-react";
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
      // Generate questions via edge function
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

      // Save answer history
      if (user) {
        await supabase.from("answer_history").insert({
          user_id: user.id,
          question_id: q.id,
          answer_text: answer,
          is_correct: data.correct,
          points_awarded: data.pointsAwarded,
          feedback: data.feedback,
        });

        // Update student progress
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

  return (
    <div className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-heading font-bold text-card-foreground">✍️ Practice Questions</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="flex flex-col items-center py-12">
            <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="mt-4 text-muted-foreground text-sm">Loading questions...</p>
          </div>
        )}

        {!loading && questions.length === 0 && (
          <p className="text-center text-muted-foreground py-8">No questions available for this subtopic yet.</p>
        )}

        {!loading && q && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <div className="flex gap-2">
                <span className={`px-2 py-1 text-xs font-medium rounded ${
                  q.difficulty === "easy" ? "bg-accent/20 text-accent" :
                  q.difficulty === "medium" ? "bg-stat-amber/20 text-stat-amber" :
                  "bg-destructive/20 text-destructive"
                }`}>
                  {q.difficulty}
                </span>
                <span className="px-2 py-1 text-xs font-medium bg-primary/10 text-primary rounded">
                  {q.marks} marks
                </span>
              </div>
            </div>

            {q.paper_reference && (
              <p className="text-xs text-muted-foreground italic">📄 {q.paper_reference}</p>
            )}

            <div className="bg-secondary/50 p-4 rounded-lg">
              <p className="text-card-foreground leading-relaxed">{q.question_text}</p>
            </div>

            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type your answer here..."
              className="w-full p-3 border border-input rounded-lg bg-background text-foreground min-h-[120px] resize-y focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={!!feedback}
            />

            {!feedback ? (
              <Button onClick={checkAnswer} disabled={checking || !answer.trim()} className="w-full">
                {checking ? "Checking..." : "Submit Answer"}
              </Button>
            ) : (
              <div className="space-y-3">
                <div className={`p-4 rounded-lg ${feedback.correct ? "bg-accent/10" : "bg-destructive/10"}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`font-heading font-bold ${feedback.correct ? "text-accent" : "text-destructive"}`}>
                      {feedback.correct ? "✓ Correct!" : "✗ Not quite"}
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      {feedback.pointsAwarded}/{q.marks} marks
                    </span>
                  </div>
                  <p className="text-sm text-card-foreground">{feedback.feedback}</p>
                  {feedback.improvementTips && (
                    <p className="text-sm text-primary mt-2">💡 {feedback.improvementTips}</p>
                  )}
                </div>

                {q.examiner_notes && (
                  <details className="text-sm text-muted-foreground">
                    <summary className="cursor-pointer hover:text-foreground font-medium">📋 Examiner Notes</summary>
                    <p className="mt-2 pl-4 border-l-2 border-border py-1">{q.examiner_notes}</p>
                  </details>
                )}

                <div className="flex gap-2">
                  {currentIdx < questions.length - 1 && (
                    <Button onClick={nextQuestion} className="flex-1">Next Question →</Button>
                  )}
                  <Button variant="outline" onClick={onClose}>Done</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PracticeModal;
