import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronRight, ChevronLeft, SkipForward, Award, AlertCircle, CheckCircle2, Zap, Flame, RotateCcw, Sparkles, BookOpen, Target, Lightbulb, Heart } from "lucide-react";

/** Students get small sets (not the whole bank) — shuffled, 5 at a time. */
const SET_SIZE = 5;
function pickSet<T>(rows: T[]): T[] {
  const a = [...rows];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, SET_SIZE);
}
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import FactLoadingScreen from "@/components/FactLoadingScreen";
import { useAuth } from "@/hooks/useAuth";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { getQuestionTextClass, isLongQuestion } from "@/lib/questionFormat";
import StudentText from "@/components/StudentText";
import MultipartQuestionRenderer from "@/components/MultipartQuestionRenderer";
import QuestionFigure from "@/components/QuestionFigure";
import AssessmentSession from "@/components/AssessmentSession";
import { hasParts, detectInlineParts, cleanQuestionText } from "@/lib/questionParse";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { recordAttempt } from "@/services/attempts";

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
  const queryClient = useQueryClient();
  const { isSuperAdmin } = useAdminAccess();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [setNumber, setSetNumber] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<{
    pointsAwarded: number;
    maxMarks?: number;
    feedback: string;
    improvementTips: string;
    correct: boolean;
    status?: "correct" | "partial" | "incorrect";
    studentAnswer?: string;
    gotRight?: string[];
    lostMarks?: string[];
    modelAnswer?: string | null;
    acceptedAnswers?: string[];
    improvementTip?: string;
    teacherExplanation?: string;
    examinerNote?: string;
    debug?: any;
    marker?: string;
  } | null>(null);

  const [checking, setChecking] = useState(false);
  const [sessionXP, setSessionXP] = useState(0);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [emotionalState, setEmotionalState] = useState<"idle" | "correct" | "incorrect">("idle");

  useEffect(() => { loadQuestions(); }, [subjectKey, topicId, subtopic]);

  // Reset emotional state after animation
  useEffect(() => {
    if (emotionalState !== "idle") {
      const t = setTimeout(() => setEmotionalState("idle"), 1500);
      return () => clearTimeout(t);
    }
  }, [emotionalState]);

  const loadQuestions = async () => {
    setLoading(true);
    let answeredIds: string[] = [];
    if (user) {
      const client = supabase as any;
      const [{ data: history }, { data: reset }] = await Promise.all([
        supabase.from("answer_history").select("question_id,created_at").eq("user_id", user.id),
        client.from("practice_resets").select("reset_at").eq("user_id", user.id)
          .eq("subject_key", subjectKey).eq("topic_id", topicId).eq("subtopic", subtopic)
          .maybeSingle(),
      ]);
      const resetAt = reset?.reset_at ? new Date(reset.reset_at).getTime() : 0;
      answeredIds = (history || [])
        .filter((h: any) => h.question_id && new Date(h.created_at).getTime() > resetAt)
        .map((h: any) => h.question_id);
    }

    // Match either the exact subtopic or the whole topic (the Subjects page opens
    // practice at topic level), always scoped to this subject (case-insensitive).
    const esc = (v: string) => `"${v.replace(/"/g, '\\"')}"`;
    const matchFilter = `subtopic.ilike.${esc(subtopic)},topic.eq.${esc(topicId)},topic.ilike.${esc(subtopic)}`;

    // 1. Prefer approved assessment_objects (examiner-engine output).
    const { data: aoRows } = await supabase
      .from("assessment_objects")
      .select("id, title, scenario, difficulty, total_marks, revision_advice, subtopic, figure_image_url")
      .ilike("subject", subjectKey)
      .or(matchFilter)
      .in("status", ["approved", "published"])
      .is("retired_at", null)
      .order("created_at", { ascending: false })
      .limit(40);

    if (aoRows && aoRows.length > 0) {
      setAssessments(pickSet(aoRows));
      setSetNumber((n) => n + 1);
      setQuestions([]);
      setLoading(false);
      return;
    }
    setAssessments([]);

    const { data, error } = await supabase
      .from("zscribe_questions")
      .select("id, question_text, question_stem, marks, marking_points, explanation, difficulty, image_url, visual_image_url, image_alt_text, visual_title")
      .ilike("subject", subjectKey)
      .or(matchFilter)
      .in("status", ["published", "approved"])
      .order("published_at", { ascending: false });

    if (error) {
      toast.error("Failed to load questions");
      setLoading(false);
      return;
    }

    const combined: Question[] = (data || []).map((r: any) => ({
      id: r.id,
      question_text: [r.question_stem, r.question_text].filter(Boolean).join("\n\n") || r.question_text || "",
      marks: r.marks ?? 1,
      marking_scheme: Array.isArray(r.marking_points)
        ? r.marking_points.map((m: any) => (typeof m === "string" ? m : (m?.point || m?.text || JSON.stringify(m))))
        : [],
      examiner_notes: r.explanation || null,
      paper_reference: r.image_url || r.visual_image_url || null,
      difficulty: r.difficulty || "medium",
    }));

    let available = combined.filter(q => !answeredIds.includes(q.id));
    if (available.length === 0 && combined.length > 0) {
      available = combined;
      toast.info("You've answered all questions! Showing them again.");
    }

    setQuestions(pickSet(available));
    setAnswer("");
    setFeedback(null);
    setCurrentIdx(0);
    setLoading(false);
  };

  const checkAnswer = async () => {
    if (!answer.trim()) return;
    const q = questions[currentIdx];
    setChecking(true);

    try {
      // Single marking path: check-answer edge function.
      // It already has a built-in rule-based pre-check + AI examiner + offline fallback,
      // so we don't need a separate keyword-marker route.
      const { data, error } = await supabase.functions.invoke("check-answer", {
        body: { questionId: q.id, studentAnswer: answer },
      });

      if (error || !data || typeof data.pointsAwarded !== "number") {
        toast.error("Couldn't grade right now — try again in a moment.");
        return;
      }

      // Normalise to feedback shape used by the rich card.
      const inferredStatus: "correct" | "partial" | "incorrect" =
        data.status || (data.pointsAwarded >= q.marks ? "correct" : data.pointsAwarded > 0 ? "partial" : "incorrect");
      const normalised = {
        pointsAwarded: data.pointsAwarded,
        maxMarks: data.maxMarks ?? q.marks,
        correct: data.correct,
        status: inferredStatus,
        feedback: data.feedback || "",
        improvementTips: data.improvementTip || data.improvementTips || "",
        studentAnswer: data.studentAnswer || answer,
        gotRight: data.gotRight || [],
        lostMarks: data.lostMarks || data.missingPoints || [],
        modelAnswer: data.modelAnswer || null,
        acceptedAnswers: data.acceptedAnswers || [],
        improvementTip: data.improvementTip || data.improvementTips || "",
        teacherExplanation: data.teacherExplanation || data.feedback || "",
        examinerNote: data.examinerNote || (q.examiner_notes ?? ""),
        debug: data.debug,
        marker: data.marker,
      };

      setFeedback(normalised);
      setEmotionalState(data.correct ? "correct" : "incorrect");


      const maxMarks = normalised.maxMarks ?? q.marks;
      const attemptResult = await recordAttempt({
        source: "practice",
        questionRef: q.id,
        subjectKey,
        topicId,
        subtopic,
        marksAwarded: normalised.pointsAwarded,
        marksMax: maxMarks,
        isCorrect: normalised.correct,
        answer,
        feedback: normalised,
      });
      const earnedXP = attemptResult?.xp_gained ?? normalised.pointsAwarded;
      setSessionXP(prev => prev + earnedXP);
      if (attemptResult?.xp_gained) toast.success(`+${attemptResult.xp_gained} XP`);
      queryClient.invalidateQueries({ queryKey: ["progress"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      if (data.correct) { setSessionStreak(prev => prev + 1); setTotalCorrect(prev => prev + 1); }
      else { setSessionStreak(0); }
    } finally { setChecking(false); }
  };

  const nextQuestion = () => {
    if (currentIdx >= questions.length - 1) { toast.success("🎉 Set complete! Here's a fresh set."); loadQuestions(); return; }
    setCurrentIdx(prev => prev + 1);
    setAnswer("");
    setFeedback(null);
    setEmotionalState("idle");
  };

  const prevQuestion = () => {
    if (currentIdx === 0) return;
    setCurrentIdx(prev => prev - 1);
    setAnswer("");
    setFeedback(null);
    setEmotionalState("idle");
  };

  const resetQuestions = async () => {
    if (!user) return;
    const { error } = await (supabase as any).from("practice_resets").upsert({
      user_id: user.id,
      subject_key: subjectKey,
      topic_id: topicId,
      subtopic,
      reset_at: new Date().toISOString(),
    }, { onConflict: "user_id,subject_key,topic_id,subtopic" });
    if (error) {
      toast.error("Couldn't reset practice. Try again.");
      return;
    }
    toast.success("Questions reset!");
    setSessionXP(0); setSessionStreak(0); setTotalCorrect(0);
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

  // Emotional border color
  const borderClass = emotionalState === "correct"
    ? "border-stat-green/60 shadow-stat-green/20"
    : emotionalState === "incorrect"
    ? "border-destructive/60 shadow-destructive/20"
    : "border-border/50 shadow-primary/10";

  return (
    <div className="fixed inset-0 bg-background/90 backdrop-blur-xl flex items-center justify-center z-50 p-4">
      <motion.div
        className={`bg-card/95 backdrop-blur-2xl rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col border-2 transition-colors duration-500 ${borderClass}`}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={
          emotionalState === "incorrect"
            ? { scale: 1, opacity: 1, x: [0, -8, 8, -6, 6, -3, 3, 0] }
            : { scale: 1, opacity: 1, x: 0 }
        }
        transition={emotionalState === "incorrect" ? { x: { duration: 0.5 } } : { type: "spring", stiffness: 200 }}
      >
        {/* Correct answer glow overlay */}
        <AnimatePresence>
          {emotionalState === "correct" && (
            <motion.div
              className="absolute inset-0 bg-stat-green/10 pointer-events-none rounded-2xl z-20"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.3, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.5 }}
            />
          )}
        </AnimatePresence>

        {/* Header */}
        <div className="px-5 py-4 border-b border-border/30 shrink-0 relative z-10">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <motion.div
                className="bg-gradient-to-br from-primary/20 to-accent/20 rounded-xl p-2"
                animate={emotionalState === "correct" ? { scale: [1, 1.2, 1] } : {}}
              >
                <Award className="h-5 w-5 text-primary" />
              </motion.div>
              <div>
                <h3 className="text-sm font-heading font-bold text-card-foreground">{subtopic}</h3>
                <p className="text-[10px] text-muted-foreground">Focus Mode • Practice</p>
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

          <div className="flex items-center gap-4 text-xs">
            <motion.div
              className="flex items-center gap-1 text-primary font-bold"
              animate={emotionalState === "correct" ? { scale: [1, 1.3, 1] } : {}}
            >
              <Zap className="h-3.5 w-3.5" /> {sessionXP} XP
            </motion.div>
            <div className="flex items-center gap-1 text-stat-amber font-bold">
              <Flame className="h-3.5 w-3.5" /> {sessionStreak} streak
            </div>
            <div className="text-muted-foreground">{totalCorrect}/{currentIdx + (feedback ? 1 : 0)} correct</div>
          </div>
          <Progress value={progressPercent} className="h-1.5 mt-2" />
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 px-5 py-4 relative z-10">
          {loading && (
            <FactLoadingScreen mode="questions" subjectKey={subjectKey} topicId={topicId} subtopic={subtopic} />
          )}

          {!loading && assessments.length > 0 && (
            <AssessmentSession
              key={setNumber}
              subjectKey={subjectKey}
              topicId={topicId}
              subtopic={subtopic}
              assessments={assessments}
              onExit={loadQuestions}
            />
          )}

          {!loading && assessments.length === 0 && questions.length === 0 && (
            <div className="text-center py-12 px-4">
              <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-foreground font-medium">Questions for this subtopic are being prepared.</p>
              <p className="text-xs text-muted-foreground mt-2">The examiner engine is generating original assessments — check back soon.</p>
            </div>
          )}

          {!loading && assessments.length === 0 && q && (
            <AnimatePresence mode="wait">
              <motion.div
                className="space-y-4"
                key={currentIdx}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.3 }}
              >
                <div className="flex items-center justify-between">
                  <span className="bg-primary/10 text-primary text-xs font-bold px-3 py-1 rounded-full">
                    Q{currentIdx + 1}/{questions.length}
                  </span>
                  <div className="flex gap-2">
                    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${diff.bg} ${diff.text}`}>{diff.label}</span>
                    <span className="px-2.5 py-1 text-xs font-semibold bg-primary/10 text-primary rounded-full">{q.marks} mark{q.marks !== 1 ? "s" : ""}</span>
                  </div>
                </div>

                <QuestionFigure table="zscribe_questions" id={q.id} text={q.question_text} existingUrl={q.paper_reference} />

                {/* Focus tunnel — cleaned question display (image markdown / base64 stripped) */}
                {(() => {
                  const cleaned = cleanQuestionText(q.question_text || "");
                  return (
                    <motion.div
                      className={`bg-card/80 backdrop-blur-xl rounded-2xl px-3 sm:px-5 py-3 sm:py-5 border border-border/30 ${isLongQuestion(cleaned.text) ? "max-h-72 overflow-y-auto" : ""}`}
                      layoutId={`question-${currentIdx}`}
                    >
                      <StudentText className={`text-card-foreground font-medium ${getQuestionTextClass(cleaned.text)}`}>{cleaned.text}</StudentText>
                    </motion.div>
                  );
                })()}

                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Type your answer..."
                  className="w-full p-4 border border-border/30 rounded-2xl bg-background/50 backdrop-blur-xl text-foreground min-h-[100px] resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all"
                  disabled={!!feedback}
                />

                {!feedback && (
                  <div className="flex items-center justify-between gap-2">
                    <Button variant="outline" size="sm" onClick={prevQuestion} disabled={currentIdx === 0} className="gap-1">
                      <ChevronLeft className="h-4 w-4" /> Previous
                    </Button>
                    <Button variant="ghost" size="sm" onClick={nextQuestion} className="gap-1 text-muted-foreground">
                      {currentIdx >= questions.length - 1 ? "New set" : "Skip"} <SkipForward className="h-4 w-4" />
                    </Button>
                  </div>
                )}
                {!feedback ? (
                  <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Button onClick={checkAnswer} disabled={checking || !answer.trim()} className="w-full gap-2">
                      {checking ? (
                        <>
                          <motion.div className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity }} />
                          Analyzing...
                        </>
                      ) : (
                        <><Zap className="h-4 w-4" /> Submit Answer</>
                      )}
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div
                    className="space-y-3"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    {(() => {
                      const status = feedback.status || (feedback.correct ? "correct" : feedback.pointsAwarded > 0 ? "partial" : "incorrect");
                      const cfg = {
                        correct:   { label: "Correct",       emoji: "✅", ring: "border-stat-green/40 bg-stat-green/5",       text: "text-stat-green",  Icon: CheckCircle2 },
                        partial:   { label: "Almost there",  emoji: "🟡", ring: "border-stat-amber/40 bg-stat-amber/5",       text: "text-stat-amber",  Icon: AlertCircle },
                        incorrect: { label: "Not yet",       emoji: "🔴", ring: "border-destructive/25 bg-destructive/5",     text: "text-destructive", Icon: AlertCircle },
                      } as const;
                      const c = cfg[status];
                      const max = feedback.maxMarks ?? q.marks;
                      return (
                        <div className={`rounded-2xl p-4 border-2 ${c.ring} space-y-4`}>
                          {/* Header — status + score */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <c.Icon className={`h-5 w-5 ${c.text}`} />
                              <span className={`font-heading font-bold ${c.text}`}>
                                {c.label} {c.emoji}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {feedback.correct && (
                                <motion.span className="text-xs font-bold text-primary flex items-center gap-1" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300 }}>
                                  <Zap className="h-3 w-3" /> +{q.marks * 10} XP
                                </motion.span>
                              )}
                              <span className="text-sm font-bold text-card-foreground bg-secondary px-2.5 py-0.5 rounded-full">
                                {feedback.pointsAwarded}/{max} marks
                              </span>
                            </div>
                          </div>

                          {/* Teacher voice — always visible, this is the headline feedback */}
                          {feedback.teacherExplanation && (
                            <div className="flex gap-2">
                              <Heart className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                               <StudentText className="text-sm text-card-foreground leading-relaxed">{feedback.teacherExplanation}</StudentText>
                            </div>
                          )}

                          {/* Correct answer — always visible */}
                          {feedback.modelAnswer && (
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary mb-1.5 flex items-center gap-1">
                                <BookOpen className="h-3.5 w-3.5" /> Correct answer
                              </p>
                               <StudentText className="text-sm text-card-foreground bg-primary/5 border border-primary/20 rounded-xl px-3 py-2">{feedback.modelAnswer}</StudentText>
                            </div>
                          )}

                          {/* Improvement tip — always visible, keeps momentum */}
                          {feedback.improvementTip && (
                            <div className="bg-stat-blue/5 border border-stat-blue/20 rounded-xl px-3 py-2 flex gap-2">
                              <Lightbulb className="h-4 w-4 text-stat-blue shrink-0 mt-0.5" />
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-stat-blue mb-0.5">Next time</p>
                                 <StudentText className="text-sm text-card-foreground">{feedback.improvementTip}</StudentText>
                              </div>
                            </div>
                          )}

                          {/* Everything else collapsed — saves scrolling on small viewports */}
                          {((feedback.gotRight && feedback.gotRight.length > 0) ||
                            (feedback.lostMarks && feedback.lostMarks.length > 0) ||
                            (feedback.acceptedAnswers && feedback.acceptedAnswers.length > 0) ||
                            feedback.studentAnswer || answer) && (
                            <details className="text-sm bg-card/60 rounded-xl border border-border/30 group">
                              <summary className="cursor-pointer hover:text-foreground font-medium px-3 py-2 text-xs text-muted-foreground flex items-center justify-between">
                                <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Show breakdown</span>
                                <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
                              </summary>
                              <div className="px-3 pb-3 space-y-3">
                                {/* Your answer */}
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Your answer</p>
                                  <p className="text-sm text-card-foreground bg-background/60 rounded-lg px-3 py-2 whitespace-pre-wrap border border-border/30">
                                    {feedback.studentAnswer || answer}
                                  </p>
                                </div>
                                {feedback.gotRight && feedback.gotRight.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-stat-green mb-1.5 flex items-center gap-1">
                                      <CheckCircle2 className="h-3.5 w-3.5" /> What you got right
                                    </p>
                                    <ul className="space-y-1">
                                      {feedback.gotRight.map((g, i) => (
                                         <li key={i} className="text-sm text-card-foreground flex gap-2"><span className="text-stat-green">✓</span><StudentText inline>{g}</StudentText></li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {feedback.lostMarks && feedback.lostMarks.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-destructive mb-1.5 flex items-center gap-1">
                                      <Target className="h-3.5 w-3.5" /> Where you lost marks
                                    </p>
                                    <ul className="space-y-1">
                                      {feedback.lostMarks.map((l, i) => (
                                         <li key={i} className="text-sm text-card-foreground flex gap-2"><span className="text-destructive">✗</span><StudentText inline>{l}</StudentText></li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {feedback.acceptedAnswers && feedback.acceptedAnswers.length > 0 && (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Also accepted</p>
                                    <ul className="space-y-1">
                                      {feedback.acceptedAnswers.map((a, i) => (
                                        <li key={i} className="text-sm text-muted-foreground flex gap-2"><span>•</span><StudentText inline>{a}</StudentText></li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </details>
                          )}


                          {/* Examiner note */}
                          {feedback.examinerNote && (
                            <details className="text-sm text-muted-foreground bg-card/50 rounded-xl border border-border/30">
                              <summary className="cursor-pointer hover:text-foreground font-medium px-3 py-2 flex items-center gap-1.5">
                                <Sparkles className="h-3.5 w-3.5" /> Examiner note
                              </summary>
                              <StudentText className="px-3 pb-3 leading-relaxed">{feedback.examinerNote}</StudentText>
                            </details>
                          )}

                          {/* Admin-only marking debug */}
                          {isSuperAdmin && feedback.debug && (
                            <details className="text-xs text-muted-foreground bg-stat-blue/5 rounded-xl border border-stat-blue/20">
                              <summary className="cursor-pointer hover:text-foreground font-medium px-3 py-2">
                                🔧 Marking debug ({feedback.marker || "—"})
                              </summary>
                              <pre className="px-3 pb-3 overflow-x-auto whitespace-pre-wrap leading-relaxed">{JSON.stringify(feedback.debug, null, 2)}</pre>
                            </details>
                          )}
                        </div>
                      );
                    })()}


                    {sessionStreak >= 3 && feedback.correct && (
                      <motion.div
                        className="bg-gradient-to-r from-stat-amber/15 to-primary/15 rounded-2xl px-4 py-3 text-center"
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring" }}
                      >
                        <p className="text-sm font-bold text-stat-amber">🔥 {sessionStreak} answer streak!</p>
                      </motion.div>
                    )}




                    <div className="flex gap-2">
                      <Button onClick={nextQuestion} className="flex-1 gap-1">
                        {currentIdx >= questions.length - 1 ? "New Set" : "Next"} <ChevronRight className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" onClick={onClose}>Done</Button>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <div className="border-t border-border/30 px-5 py-2 shrink-0 relative z-10">
        </div>
      </motion.div>
    </div>
  );
};

export default PracticeModal;
