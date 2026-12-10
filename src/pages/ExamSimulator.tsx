import Seo from "@/components/Seo";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { subjects } from "@/data/subjects";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Clock, AlertTriangle, ChevronLeft, ChevronRight, FileText, Award, Target, RotateCcw, Sparkles, Share2 } from "lucide-react";
import { toast } from "sonner";
import FactLoadingScreen from "@/components/FactLoadingScreen";
import StudentText from "@/components/StudentText";
import ShareCard from "@/components/ShareCard";
import DiagramImage from "@/components/DiagramImage";
import { toPng } from "html-to-image";
import { useQueryClient } from "@tanstack/react-query";
import { recordAttempt } from "@/services/attempts";

type Phase = "select" | "loading" | "active" | "submitting" | "results";

interface ExamQuestion {
  question_number: number;
  question_text: string;
  marks: number;
  command_word?: string;
  topic?: string;
  difficulty?: string;
  diagram_prompt?: string;
}

interface ExamPaper {
  id: string;
  title: string;
  duration_minutes: number;
  total_marks: number;
  questions: ExamQuestion[];
  paper_type: string;
  subject_key: string;
  grade_boundaries: Record<string, number>;
}

interface BreakdownRow {
  question_number: number;
  question_text: string;
  topic: string;
  marks: number;
  marks_awarded: number;
  student_answer: string;
  worked_solution: string;
  feedback: string;
  improvement: string;
}

const ExamSimulator = () => {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [phase, setPhase] = useState<Phase>("select");
  const [subjectKey, setSubjectKey] = useState<string>(params.get("subject") || "");
  const [paperType, setPaperType] = useState<"paper1" | "paper2">("paper1");
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIdx, setCurrentIdx] = useState(-1); // -1 = cover page
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [results, setResults] = useState<{ percentage: number; predicted_grade: string; total_score: number; total_marks: number; breakdown: BreakdownRow[] } | null>(null);
  const timerRef = useRef<number | null>(null);
  const shareRef = useRef<HTMLDivElement | null>(null);

  // Show every LGCSE subject — students can simulate any paper, not just the ones they pre-selected.
  const selectedSet = new Set(profile?.selected_subjects || []);
  const allKeys = Object.keys(subjects);
  const eligibleSubjects = [
    ...allKeys.filter((k) => selectedSet.has(k)),
    ...allKeys.filter((k) => !selectedSet.has(k)),
  ];

  const shareResult = async () => {
    if (!shareRef.current || !results) return;
    try {
      const dataUrl = await toPng(shareRef.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], "z-scribe-result.png", { type: "image/png" });
      if ((navigator as any).canShare?.({ files: [file] })) {
        await (navigator as any).share({
          files: [file],
          title: "My Z-scribe result",
          text: `I got ${results.percentage}% (predicted ${results.predicted_grade}) on Z-scribe!`,
        });
      } else {
        const a = document.createElement("a");
        a.href = dataUrl; a.download = "z-scribe-result.png"; a.click();
        toast.success("Image downloaded — share it on WhatsApp/TikTok");
      }
    } catch {
      toast.error("Could not generate share card");
    }
  };

  useEffect(() => { if (!authLoading && !user) navigate("/auth"); }, [user, authLoading, navigate]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "active" || secondsLeft <= 0) return;
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) { window.clearInterval(timerRef.current!); handleSubmit(true); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  };

  const startExam = async () => {
    if (!subjectKey || !user) return;
    setPhase("loading");
    try {
      const { data, error } = await supabase.functions.invoke("generate-exam-paper", { body: { subjectKey, paperType } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const p: ExamPaper = data.paper;
      setPaper(p);
      setSecondsLeft(p.duration_minutes * 60);
      setStartedAt(Date.now());
      setAnswers({});
      setCurrentIdx(-1);

      const { data: attempt, error: aErr } = await supabase.from("exam_attempts").insert({
        user_id: user.id, paper_id: p.id, subject_key: p.subject_key, paper_type: p.paper_type,
        total_marks: p.total_marks, status: "in_progress",
      }).select().single();
      if (aErr) throw aErr;
      setAttemptId(attempt.id);
      setPhase("active");
    } catch (e: any) {
      toast.error(e.message || "Failed to start exam");
      setPhase("select");
    }
  };

  const handleSubmit = async (auto = false) => {
    if (!attemptId || !paper) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    const timeTaken = Math.floor((Date.now() - startedAt) / 1000);
    setPhase("submitting");
    if (auto) toast("Time's up — submitting your paper");

    try {
      // Combine sub-part answers per question into one string per question_number
      const finalAnswers: Record<string, string> = {};
      paper.questions.forEach(q => {
        const c = combinedAnswer(q);
        if (c) finalAnswers[String(q.question_number)] = c;
      });
      await supabase.from("exam_attempts").update({
        answers: finalAnswers, time_taken_seconds: timeTaken, status: "submitted",
      }).eq("id", attemptId);

      const { data, error } = await supabase.functions.invoke("grade-exam", { body: { attemptId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const a = data.attempt;
      setResults({
        percentage: a.percentage,
        predicted_grade: a.predicted_grade,
        total_score: a.total_score,
        total_marks: a.total_marks,
        breakdown: a.breakdown,
      });
      if (user) {
        let totalXp = 0;
        for (const row of (a.breakdown || []) as BreakdownRow[]) {
          const result = await recordAttempt({
            source: "exam",
            questionRef: `${attemptId}:${row.question_number}`,
            subjectKey: paper.subject_key,
            topicId: row.topic || "exam",
            subtopic: row.topic || "Exam question",
            marksAwarded: row.marks_awarded,
            marksMax: row.marks,
            isCorrect: row.marks_awarded >= row.marks,
            answer: row.student_answer,
            feedback: { feedback: row.feedback, improvement: row.improvement, worked_solution: row.worked_solution },
          });
          totalXp += result?.xp_gained || row.marks_awarded;
        }
        if (totalXp > 0) toast.success(`+${totalXp} XP`);
        queryClient.invalidateQueries({ queryKey: ["progress"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      }
      setPhase("results");
    } catch (e: any) {
      toast.error(e.message || "Grading failed");
      setPhase("active");
    }
  };

  const reset = () => {
    setPhase("select"); setPaper(null); setAttemptId(null); setAnswers({}); setResults(null); setCurrentIdx(-1);
  };

  // Parse sub-parts like "(a) ... (b) ..." inside a question
  const parseParts = (text: string): { letter: string | null; text: string }[] => {
    const matches = [...text.matchAll(/\(([a-z])\)/gi)];
    if (matches.length < 2) return [{ letter: null, text }];
    const out: { letter: string | null; text: string }[] = [];
    const stem = text.slice(0, matches[0].index!).trim();
    if (stem) out.push({ letter: null, text: stem });
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index! + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index! : text.length;
      out.push({ letter: matches[i][1].toLowerCase(), text: text.slice(start, end).trim() });
    }
    return out;
  };

  // Combine sub-part answers for a question into the single string used for grading
  const combinedAnswer = (q: ExamQuestion) => {
    const parts = parseParts(q.question_text).filter(p => p.letter);
    if (parts.length === 0) return answers[String(q.question_number)] || "";
    return parts
      .map(p => {
        const v = (answers[`${q.question_number}_${p.letter}`] || "").trim();
        return v ? `(${p.letter}) ${v}` : "";
      })
      .filter(Boolean)
      .join("\n\n");
  };

  const isQuestionAnswered = (q: ExamQuestion) => combinedAnswer(q).trim().length > 0;

  const answeredCount = paper ? paper.questions.filter(isQuestionAnswered).length : 0;

  if (phase === "select") {
    return (
      <LivingLayout>
      <Seo title="LGCSE Exam Simulator — Z-Scribe" description="Sit timed LGCSE-style mock exams and get marked feedback on every answer." path="/exam" />
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
          <div className="text-center space-y-2">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/30">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-bold text-primary">EXAM SIMULATION MODE</span>
            </motion.div>
            <h1 className="text-3xl font-heading font-bold">Real LGCSE Exam Conditions</h1>
            <p className="text-sm text-muted-foreground">Timed paper. No hints. Examiner-style grading. Predicted grade.</p>
          </div>

          <div className="bg-card/80 backdrop-blur-xl rounded-2xl p-5 border border-border/30 space-y-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Subject</label>
              <div className="grid grid-cols-2 gap-2 mt-2 max-h-[50vh] overflow-y-auto pr-1">
                {eligibleSubjects.map((k) => {
                  const s = subjects[k as keyof typeof subjects];
                  if (!s) return null;
                  return (
                    <button key={k} onClick={() => setSubjectKey(k)} className={`p-3 rounded-xl border text-left transition-all ${subjectKey === k ? "border-primary bg-primary/10" : "border-border/30 hover:border-primary/50"}`}>
                      <div className="text-2xl">{s.icon}</div>
                      <div className="text-sm font-semibold mt-1">{s.name}</div>
                    </button>
                  );
                })}
              </div>
              <div className="text-[10px] text-muted-foreground mt-1">{eligibleSubjects.length} subjects available · scroll to see all</div>
            </div>

            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Paper Type</label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => setPaperType("paper1")} className={`p-3 rounded-xl border text-left transition-all ${paperType === "paper1" ? "border-primary bg-primary/10" : "border-border/30 hover:border-primary/50"}`}>
                  <div className="font-bold text-sm">Paper 1</div>
                  <div className="text-xs text-muted-foreground">60 min · 40 marks · short structured</div>
                </button>
                <button onClick={() => setPaperType("paper2")} className={`p-3 rounded-xl border text-left transition-all ${paperType === "paper2" ? "border-primary bg-primary/10" : "border-border/30 hover:border-primary/50"}`}>
                  <div className="font-bold text-sm">Paper 2</div>
                  <div className="text-xs text-muted-foreground">120 min · 80 marks · extended response</div>
                </button>
              </div>
            </div>

            <div className="bg-stat-amber/10 border border-stat-amber/30 rounded-xl p-3 flex gap-2">
              <AlertTriangle className="h-4 w-4 text-stat-amber shrink-0 mt-0.5" />
              <p className="text-xs text-stat-amber">Once started, the timer cannot be paused. Treat this like the real thing.</p>
            </div>

            <Button onClick={startExam} disabled={!subjectKey} className="w-full" size="lg">
              <FileText className="h-4 w-4 mr-2" /> Start Exam
            </Button>
          </div>

        </div>
      </LivingLayout>
    );
  }

  if (phase === "loading") {
    return <LivingLayout><div className="max-w-2xl mx-auto px-4 py-10"><FactLoadingScreen mode="questions" subjectKey={subjectKey} topicId="exam" subtopic={paperType} /></div></LivingLayout>;
  }

  if (phase === "active" && paper) {
    const isCover = currentIdx === -1;
    const q = !isCover ? paper.questions[currentIdx] : null;
    const parts = q ? parseParts(q.question_text) : [];
    const lowTime = secondsLeft < 300;
    const totalPages = paper.questions.length + 1; // +1 cover
    const pageNumber = currentIdx + 2; // cover=1, q0=2...
    const subjectName = subjects[paper.subject_key as keyof typeof subjects]?.name || paper.subject_key;

    return (
      <div className="fixed inset-0 bg-background z-40 flex flex-col">
        {/* Exam header */}
        <div className="border-b border-border/30 bg-card/80 backdrop-blur-xl px-4 py-3 shrink-0">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground truncate">{paper.title}</div>
              <div className="text-[10px] text-muted-foreground/70">
                {isCover ? "Cover Page" : `Question ${q!.question_number} of ${paper.questions.length}`} · Page {pageNumber} of {totalPages} · {answeredCount} answered
              </div>
            </div>
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono font-bold tabular-nums ${lowTime ? "bg-destructive/15 text-destructive animate-pulse" : "bg-primary/10 text-primary"}`}>
              <Clock className="h-4 w-4" /> {formatTime(secondsLeft)}
            </div>
          </div>
          <div className="max-w-3xl mx-auto mt-2"><Progress value={(answeredCount / paper.questions.length) * 100} className="h-1" /></div>
        </div>

        {/* Page body */}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          <div className="max-w-3xl mx-auto">
            <AnimatePresence mode="wait">
              {isCover ? (
                <motion.div key="cover" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.25 }}
                  className="bg-card/80 backdrop-blur-xl rounded-2xl p-6 sm:p-10 border border-border/30 space-y-6 min-h-[60vh]">
                  <div className="text-center space-y-2 border-b border-border/30 pb-6">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Examinations Council of Lesotho · Mock</div>
                    <h1 className="text-2xl sm:text-3xl font-heading font-bold">{subjectName}</h1>
                    <div className="text-sm font-semibold text-primary">{paper.paper_type === "paper1" ? "Paper 1" : "Paper 2"}</div>
                    <div className="text-xs text-muted-foreground">Time: {paper.duration_minutes} minutes · Total marks: {paper.total_marks}</div>
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Instructions to Candidates</h2>
                    <ol className="list-decimal pl-5 space-y-2 text-sm">
                      <li>Write your answers in the spaces provided below each question.</li>
                      <li>Answer <strong>all</strong> questions.</li>
                      <li>The number of marks is given in brackets <strong>[ ]</strong> at the end of each question.</li>
                      <li>You may use a non-programmable calculator where appropriate.</li>
                      <li>Show all working clearly. Marks may be awarded for working even if the final answer is incorrect.</li>
                      <li>Use the <em>Turn over →</em> button at the bottom to move to the next page.</li>
                      <li>Once the timer reaches zero, the paper will be submitted automatically.</li>
                    </ol>
                  </div>

                  <div className="bg-stat-amber/10 border border-stat-amber/30 rounded-xl p-3 text-xs text-stat-amber">
                    Treat this paper as if you were sitting the real LGCSE exam. No hints, no pausing.
                  </div>

                  <div className="text-center pt-4">
                    <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground/60">— Page 1 —</div>
                  </div>
                </motion.div>
              ) : (
                <motion.div key={`q-${currentIdx}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}
                  className="bg-card/80 backdrop-blur-xl rounded-2xl p-5 sm:p-7 border border-border/30 space-y-5">
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <span className="font-bold bg-primary/10 text-primary px-2 py-1 rounded">Question {q!.question_number}</span>
                    {q!.command_word && <span className="bg-secondary px-2 py-1 rounded font-medium">{q!.command_word}</span>}
                    {q!.topic && <span className="text-muted-foreground">{q!.topic}</span>}
                    <span className="ml-auto font-bold bg-stat-amber/15 text-stat-amber px-2 py-1 rounded">[{q!.marks} marks]</span>
                  </div>

                  {q!.diagram_prompt && q!.diagram_prompt.trim().length > 0 && (
                    <DiagramImage prompt={q!.diagram_prompt} title={`Figure for Question ${q!.question_number}`} />
                  )}

                  {parts.map((part, idx) => {
                    const isStem = !part.letter;
                    const key = isStem ? String(q!.question_number) : `${q!.question_number}_${part.letter}`;
                    return (
                      <div key={idx} className="space-y-2">
                        <div className="flex gap-2">
                          {part.letter && (
                            <span className="font-bold text-foreground shrink-0">({part.letter})</span>
                          )}
                          <StudentText className="text-sm flex-1">{part.text}</StudentText>
                        </div>
                        {(part.letter || parts.length === 1) && (
                          <textarea
                            value={answers[key] || ""}
                            onChange={(e) => setAnswers(a => ({ ...a, [key]: e.target.value }))}
                            placeholder={part.letter ? `Answer for (${part.letter})...` : "Write your answer..."}
                            className="w-full p-3 border border-dashed border-border/50 rounded-xl bg-background/40 text-foreground min-h-[110px] resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                          />
                        )}
                      </div>
                    );
                  })}

                  <div className="text-center pt-3 border-t border-border/30">
                    <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground/60">— Page {pageNumber} —</div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Footer nav */}
        <div className="border-t border-border/30 bg-card/80 backdrop-blur-xl px-4 py-3 shrink-0">
          <div className="max-w-3xl mx-auto flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={isCover} onClick={() => setCurrentIdx(i => i - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex-1 flex gap-1 overflow-x-auto px-1 py-1">
              {paper.questions.map((qq, i) => {
                const ans = isQuestionAnswered(qq);
                return (
                  <button key={qq.question_number} onClick={() => setCurrentIdx(i)}
                    className={`shrink-0 w-7 h-7 rounded text-[10px] font-bold transition-all ${i === currentIdx ? "bg-primary text-primary-foreground" : ans ? "bg-stat-green/20 text-stat-green" : "bg-secondary text-muted-foreground"}`}>
                    {qq.question_number}
                  </button>
                );
              })}
            </div>
            {currentIdx < paper.questions.length - 1 ? (
              <Button size="sm" onClick={() => setCurrentIdx(i => i + 1)}>
                Turn over <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button size="sm" onClick={() => handleSubmit(false)} className="bg-stat-green hover:bg-stat-green/90">Submit</Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "submitting") {
    return <LivingLayout><div className="max-w-2xl mx-auto px-4 py-10"><FactLoadingScreen mode="questions" subjectKey={subjectKey} topicId="grading" subtopic="Examiner is marking your paper" /></div></LivingLayout>;
  }

  if (phase === "results" && results) {
    const gradeColor =
      results.predicted_grade === "A" ? "text-stat-green" :
      results.predicted_grade === "B" ? "text-stat-blue" :
      results.predicted_grade === "C" ? "text-primary" :
      results.predicted_grade === "D" ? "text-stat-amber" :
      "text-destructive";
    return (
      <LivingLayout>
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring" }}
            className="bg-card/80 backdrop-blur-xl rounded-2xl p-6 border border-border/30 text-center space-y-3">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">If exams were today, you would likely get</div>
            <div className={`text-7xl font-heading font-bold ${gradeColor}`}>{results.predicted_grade}</div>
            <div className="text-xl font-bold">{results.total_score} / {results.total_marks}<span className="text-muted-foreground text-sm"> ({results.percentage}%)</span></div>
            <Progress value={results.percentage} className="h-2" />
          </motion.div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><Target className="h-4 w-4" /> Question Breakdown</h2>
            {results.breakdown.map((b) => {
              const full = b.marks_awarded === b.marks;
              const partial = b.marks_awarded > 0 && !full;
              return (
                <details key={b.question_number} className="bg-card/60 backdrop-blur-xl rounded-xl border border-border/30 overflow-hidden">
                  <summary className="cursor-pointer p-3 flex items-center gap-3 hover:bg-secondary/30">
                    <span className={`shrink-0 h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${full ? "bg-stat-green/20 text-stat-green" : partial ? "bg-stat-amber/20 text-stat-amber" : "bg-destructive/20 text-destructive"}`}>
                      {b.question_number}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-muted-foreground truncate">{b.topic}</div>
                      <div className="text-sm font-medium truncate">{b.question_text}</div>
                    </div>
                    <span className="shrink-0 text-xs font-bold">{b.marks_awarded}/{b.marks}</span>
                  </summary>
                  <div className="px-4 pb-4 pt-1 space-y-3 text-sm">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">Your answer</div>
                      <div className="bg-background/50 rounded-lg p-2 text-xs whitespace-pre-wrap">{b.student_answer || <em className="text-muted-foreground">(blank)</em>}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">Examiner feedback</div>
                      <div className="text-xs">{b.feedback}</div>
                    </div>
                    {b.improvement && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-primary mb-1">💡 To improve</div>
                        <div className="text-xs text-primary">{b.improvement}</div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stat-green mb-1">Worked solution</div>
                      <div className="bg-stat-green/5 border border-stat-green/20 rounded-lg p-2 text-xs prose prose-sm dark:prose-invert max-w-none">
                        <StudentText>{b.worked_solution}</StudentText>
                      </div>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>

          {/* Hidden share card for export */}
          <div style={{ position: "absolute", left: -9999, top: 0 }}>
            <div ref={shareRef as any}>
              <ShareCard
                title={`${results.percentage}% on ${subjects[subjectKey as keyof typeof subjects]?.name || subjectKey}`}
                subjectIcon={subjects[subjectKey as keyof typeof subjects]?.icon || "📘"}
                subjectName={subjects[subjectKey as keyof typeof subjects]?.name || subjectKey}
                metric={results.predicted_grade}
                subline="Predicted grade"
                handle={(profile as any)?.handle}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}><Award className="h-4 w-4 mr-1" /> Home</Button>
            <Button variant="outline" size="sm" onClick={shareResult}><Share2 className="h-4 w-4 mr-1" /> Share</Button>
            <Button size="sm" onClick={reset}><RotateCcw className="h-4 w-4 mr-1" /> New</Button>
          </div>
        </div>
      </LivingLayout>
    );
  }

  return null;
};

export default ExamSimulator;
