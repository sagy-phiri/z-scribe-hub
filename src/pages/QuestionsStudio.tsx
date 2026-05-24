import { useEffect, useMemo, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { subjects as SUBJECTS_DATA } from "@/data/subjects";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { toast } from "sonner";

import {
  HelpCircle,
  Sparkles,
  RefreshCcw,
  Save,
  CheckCircle2,
  Trash2,
  Plus,
  Shield,
  Target,
  Flame,
  Award,
  Zap,
  Eye,
  FileText,
  ChevronLeft,
  ChevronRight,
  SkipForward,
} from "lucide-react";

type QuestionStatus = "draft" | "needs_review" | "approved" | "published";

const superscriptMap: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

const subscriptMap: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
};

const toSuperscript = (value: string) =>
  value
    .split("")
    .map((char) => superscriptMap[char] || char)
    .join("");

const toSubscript = (value: string) =>
  value
    .split("")
    .map((char) => subscriptMap[char] || char)
    .join("");

const formatDisplayText = (raw: unknown) => {
  let text = String(raw || "");

  text = text
    .replace(/\bcm\^2\b/g, "cm²")
    .replace(/\bcm\^3\b/g, "cm³")
    .replace(/\bmm\^2\b/g, "mm²")
    .replace(/\bmm\^3\b/g, "mm³")
    .replace(/\bm\^2\b/g, "m²")
    .replace(/\bm\^3\b/g, "m³")
    .replace(/\bkm\^2\b/g, "km²")
    .replace(/\bkm\^3\b/g, "km³")
    .replace(/\bH2O\b/g, "H₂O")
    .replace(/\bCO2\b/g, "CO₂")
    .replace(/\bO2\b/g, "O₂")
    .replace(/\bH2SO4\b/g, "H₂SO₄")
    .replace(/\bNa2CO3\b/g, "Na₂CO₃")
    .replace(/\bCaCO3\b/g, "CaCO₃");

  text = text.replace(/([a-zA-Z0-9)])\^(-?\d+)/g, (_, base, power) => {
    return `${base}${toSuperscript(power)}`;
  });

  text = text.replace(/([A-Z][a-z]?)(\d+)/g, (_, element, number) => {
    return `${element}${toSubscript(number)}`;
  });

  text = text
    .replace(/\bdiagram below\b/gi, "diagram above")
    .replace(/\bfigure below\b/gi, "figure above")
    .replace(/\bimage below\b/gi, "image above")
    .replace(/\btable below\b/gi, "table above")
    .replace(/\bdiagram shown below\b/gi, "diagram shown above")
    .replace(/\bfigure shown below\b/gi, "figure shown above")
    .replace(/\bimage shown below\b/gi, "image shown above")
    .replace(/\btable shown below\b/gi, "table shown above");

  text = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+/g, "")
    .replace(/\[\s*(Visual|Diagram|Image|Figure)\s*[:\-][^\]]*\]/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .trim();

  return text;
};

const getQuestionTextClass = (text: string) => {
  const length = text.length;

  if (length < 120) return "text-base sm:text-lg leading-relaxed";
  if (length < 300) return "text-sm sm:text-base leading-relaxed";
  if (length < 600) return "text-sm leading-relaxed";
  return "text-sm leading-relaxed max-h-72 overflow-y-auto pr-1";
};

const normalizeTable = (table: any) => {
  if (!table || typeof table !== "object") return null;

  if (Array.isArray(table.columns) && Array.isArray(table.rows)) {
    return table;
  }

  return null;
};

const getQuestionNumber = (q: any, fallback: number) => {
  const display = Number(q?.display_order);
  if (!Number.isNaN(display) && display > 0) return display;

  const title = String(q?.question_title || "");
  const match = title.match(/question\s+(\d+)/i);
  if (match) return Number(match[1]);

  return fallback;
};

const sortQuestions = (rows: any[]) => {
  return [...rows].sort((a, b) => {
    const ao = Number(a.display_order || 0);
    const bo = Number(b.display_order || 0);

    if (ao !== bo) return ao - bo;

    return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
  });
};

const TableRenderer = ({ table }: { table: any }) => {
  const normal = normalizeTable(table);
  if (!normal) return null;

  return (
    <div className="w-full overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full min-w-[520px] text-xs sm:text-sm">
        <thead>
          <tr className="bg-muted">
            {normal.columns.map((column: string, index: number) => (
              <th key={index} className="px-3 py-2 text-left font-bold">
                {formatDisplayText(column)}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {normal.rows.map((row: string[], rowIndex: number) => (
            <tr key={rowIndex} className="border-t">
              {row.map((cell: string, cellIndex: number) => (
                <td key={cellIndex} className="px-3 py-2 align-top">
                  {formatDisplayText(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const VisualRenderer = ({ question }: { question: any }) => {
  const svg = String(question?.visual_svg || "").trim();
  const imageUrl = String(question?.visual_image_url || "").trim();

  if (!svg && !imageUrl) return null;

  return (
    <div className="rounded-2xl border bg-white p-2 sm:p-3 shadow-sm">
      {svg ? (
        <div
          className="mx-auto w-full max-h-[360px] overflow-auto [&_svg]:w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <img src={imageUrl} alt="Question visual" className="mx-auto max-h-[360px] w-full object-contain" />
      )}

      <p className="mt-2 text-center text-[11px] text-muted-foreground">
        Use the diagram above to answer the question.
      </p>
    </div>
  );
};

const AnswerBox = ({
  id,
  value,
  placeholder,
  lines,
  onChange,
}: {
  id: string;
  value: string;
  placeholder: string;
  lines: number;
  onChange: (id: string, value: string) => void;
}) => {
  return (
    <Textarea
      value={value || ""}
      onChange={(e) => onChange(id, e.target.value)}
      placeholder={placeholder || "Type your answer..."}
      className="resize-none rounded-2xl text-sm"
      style={{
        minHeight: `${Math.max(4, lines || 4) * 28}px`,
      }}
    />
  );
};

const MultipartQuestionRenderer = ({
  question,
  answers,
  onAnswerChange,
  onSubmit,
}: {
  question: any;
  answers: Record<string, string>;
  onAnswerChange: (id: string, value: string) => void;
  onSubmit?: () => void;
}) => {
  const parts = Array.isArray(question?.question_parts) ? question.question_parts : [];
  const isMultipart = question?.question_format === "stem_parts" && parts.length > 0;

  const steps: any[] = useMemo(() => {
    if (!isMultipart) return [{ type: "single", id: "single", label: "Question" }];

    return [
      { type: "stem", id: "stem", label: "Stem" },
      ...parts.map((part: any, index: number) => ({
        type: "part",
        id: part.id || String.fromCharCode(97 + index),
        label: String(part.label || `(${String.fromCharCode(97 + index)})`)
          .replace(/[()]/g, "")
          .toUpperCase(),
        part,
      })),
    ];
  }, [isMultipart, parts]);

  const [stepIndex, setStepIndex] = useState(0);
  const step: any = steps[stepIndex];

  const goPrev = () => setStepIndex((current) => Math.max(0, current - 1));
  const goNext = () => setStepIndex((current) => Math.min(steps.length - 1, current + 1));

  const singleText = formatDisplayText(question?.question_text);
  const stemText = formatDisplayText(question?.question_stem || question?.context);

  return (
    <div
      className="space-y-4"
      onTouchStart={(e) => {
        const x = e.touches[0].clientX;
        (e.currentTarget as any).dataset.startX = String(x);
      }}
      onTouchEnd={(e) => {
        const startX = Number((e.currentTarget as any).dataset.startX || 0);
        const endX = e.changedTouches[0].clientX;
        const diff = endX - startX;

        if (Math.abs(diff) < 60) return;
        if (diff < 0) goNext();
        if (diff > 0) goPrev();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {steps.map((s, index) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStepIndex(index)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
              index === stepIndex
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {!isMultipart && (
        <div className="space-y-4">
          <VisualRenderer question={question} />
          <TableRenderer table={question?.stem_table} />

          <div className="rounded-2xl border bg-muted/30 p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{question?.marks || 1} mark(s)</Badge>
              <Badge variant="secondary">{question?.command_word || "answer"}</Badge>
            </div>

            <p className={`whitespace-pre-wrap ${getQuestionTextClass(singleText)}`}>
              {singleText || "No question text yet."}
            </p>
          </div>

          <AnswerBox
            id="single"
            value={answers.single || ""}
            placeholder={question?.answer_space_placeholder || "Type your answer..."}
            lines={question?.answer_space_lines || 4}
            onChange={onAnswerChange}
          />

          <Button
            type="button"
            onClick={onSubmit}
            disabled={!String(answers.single || "").trim()}
            className="w-full rounded-2xl"
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Submit Answer
          </Button>
        </div>
      )}

      {isMultipart && step.type === "stem" && (
        <div className="space-y-4">
          <VisualRenderer question={question} />
          <TableRenderer table={question?.stem_table} />

          <div className="rounded-2xl border bg-muted/30 p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{question?.marks || 1} total mark(s)</Badge>
              <Badge variant="secondary">Read first</Badge>
            </div>

            <p className={`whitespace-pre-wrap ${getQuestionTextClass(stemText)}`}>
              {stemText || "Read the information above before answering the question parts."}
            </p>
          </div>

          <Button type="button" onClick={goNext} className="w-full rounded-2xl">
            Start Question
            <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      )}

      {isMultipart && step.type === "part" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-muted/30 p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                Question {question?.display_order || ""}
                {step.part?.label || ""}
              </Badge>
              <Badge variant="outline">{step.part?.marks || 1} mark(s)</Badge>
            </div>

            <p className={`whitespace-pre-wrap ${getQuestionTextClass(formatDisplayText(step.part?.question_text))}`}>
              {formatDisplayText(step.part?.question_text)}
            </p>
          </div>

          <AnswerBox
            id={step.id}
            value={answers[step.id] || ""}
            placeholder={step.part?.placeholder || "Type your answer..."}
            lines={step.part?.answer_space_lines || 4}
            onChange={onAnswerChange}
          />

          <div className="grid grid-cols-3 gap-2">
            <Button type="button" variant="outline" onClick={goPrev} disabled={stepIndex === 0} className="rounded-2xl">
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={goNext}
              disabled={stepIndex === steps.length - 1}
              className="rounded-2xl"
            >
              <SkipForward className="h-4 w-4" />
              <span className="hidden sm:inline">Skip</span>
            </Button>

            {stepIndex === steps.length - 1 ? (
              <Button type="button" onClick={onSubmit} className="rounded-2xl">
                Submit
              </Button>
            ) : (
              <Button type="button" onClick={goNext} className="rounded-2xl">
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const QuestionsStudio = () => {
  const { user } = useAuth();
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();

  const [subjectKey, setSubjectKey] = useState("biology");
  const [topicId, setTopicId] = useState("");
  const [subtopic, setSubtopic] = useState("");

  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>("");
  const [pendingQuestionId, setPendingQuestionId] = useState<string>("");
  const [allQuestions, setAllQuestions] = useState<any[]>([]);

  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("all");

  const [count, setCount] = useState(5);
  const [difficultyMix, setDifficultyMix] = useState("exam-style");
  const [questionType, setQuestionType] = useState("mixed");
  const [includeVisuals, setIncludeVisuals] = useState(true);

  const [lastDebug, setLastDebug] = useState<any>(null);

  const canView = isSuperAdmin || hasPermission("questions_studio.view");
  const canEdit =
    isSuperAdmin ||
    hasPermission("questions_studio.edit") ||
    hasPermission("questions_studio.generate") ||
    hasPermission("questions_studio.publish");

  const subject = SUBJECTS_DATA[subjectKey];
  const subjectName = subject?.name || "";
  const topic = subject?.topics.find((t) => t.id === topicId);
  const topicName = topic?.name || "";

  const selectedQuestion = questions.find((q) => q.id === selectedQuestionId) || questions[0] || null;

  useEffect(() => {
    setTopicId("");
    setSubtopic("");
    setQuestions([]);
    setSelectedQuestionId("");
    setPendingQuestionId("");
  }, [subjectKey]);

  useEffect(() => {
    setSubtopic("");
    setQuestions([]);
    setSelectedQuestionId("");
    setPendingQuestionId("");
  }, [topicId]);

  useEffect(() => {
    if (!subjectName || !topicName || !subtopic) return;

    loadQuestions(pendingQuestionId).then(() => {
      if (pendingQuestionId) setPendingQuestionId("");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectName, topicName, subtopic]);

  useEffect(() => {
    if (canView) refreshList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canView, filter]);

  const loadQuestions = async (preferredId?: string) => {
    const { data, error } = await supabase
      .from("zscribe_questions")
      .select("*")
      .eq("subject", subjectName)
      .eq("topic", topicName)
      .eq("subtopic", subtopic)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      toast.error(error.message);
      return [];
    }

    const rows = sortQuestions(data || []);
    setQuestions(rows);

    const preferredStillExists = preferredId && rows.some((q) => q.id === preferredId);
    setSelectedQuestionId(preferredStillExists ? preferredId : rows[0]?.id || "");

    return rows;
  };

  const refreshList = async () => {
    let q = supabase
      .from("zscribe_questions")
      .select("id,subject,topic,subtopic,question_title,display_order,difficulty,marks,status,updated_at")
      .order("updated_at", { ascending: false })
      .limit(300);

    if (filter !== "all") q = q.eq("status", filter);

    const { data, error } = await q;

    if (error) {
      toast.error(error.message);
      return;
    }

    setAllQuestions(data || []);
  };

  const generateQuestions = async () => {
    if (!subjectName || !topicName || !subtopic) {
      toast.error("Pick subject, topic, and subtopic first");
      return;
    }

    const safeCount = Math.max(1, Math.min(20, Number(count) || 1));

    setBusy(true);
    setLastDebug(null);

    const { data, error } = await supabase.functions.invoke("generate-questions", {
      body: {
        subject: subjectName,
        topic: topicName,
        subtopic,
        count: safeCount,
        difficultyMix,
        questionType,
        includeVisuals,
        mode: "append",
      },
    });

    setBusy(false);

    if (error || data?.error) {
      toast.error(data?.error || error?.message || "Generation failed");
      return;
    }

    const returnedQuestions = data?.questions || [];
    const preferredId = returnedQuestions[0]?.id || "";

    setLastDebug({
      requestedCount: data?.requestedCount,
      count: data?.count,
      totalCount: data?.totalCount,
      startNumber: data?.startNumber,
      endNumber: data?.endNumber,
      provider: data?.provider,
      model: data?.model,
      subject: data?.subject || subjectName,
      topic: data?.topic || topicName,
      subtopic: data?.subtopic || subtopic,
      loadedInUI: questions.length,
    });

    const freshRows = await loadQuestions(preferredId);

    setLastDebug((prev: any) => ({
      ...(prev || {}),
      loadedInUI: freshRows.length,
    }));

    refreshList();

    if (data?.startNumber && data?.endNumber) {
      toast.success(`Added Question ${data.startNumber}–${data.endNumber}`);
    } else {
      toast.success(`Added ${data?.count || returnedQuestions.length || safeCount} question(s)`);
    }
  };

  const saveQuestion = async (patch: Record<string, any>) => {
    if (!selectedQuestion?.id) return;

    setSaving(true);

    const { data, error } = await supabase
      .from("zscribe_questions")
      .update({
        ...patch,
        updated_at: new Date().toISOString(),
      })
      .eq("id", selectedQuestion.id)
      .select()
      .single();

    setSaving(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setQuestions((prev) => sortQuestions(prev.map((q) => (q.id === data.id ? data : q))));
    toast.success("Saved");
    refreshList();
  };

  const setStatus = async (status: QuestionStatus) => {
    if (!selectedQuestion?.id) return;

    const patch: Record<string, any> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if ((status === "approved" || status === "published") && user?.id) {
      patch.approved_by = user.id;
    }

    saveQuestion(patch);
  };

  const addManualQuestion = async () => {
    if (!subjectName || !topicName || !subtopic) {
      toast.error("Pick subject, topic, and subtopic first");
      return;
    }

    const nextNumber = Math.max(0, ...questions.map((q, i) => getQuestionNumber(q, i + 1))) + 1;

    const row = {
      subject: subjectName,
      topic: topicName,
      subtopic,
      question_title: `Question ${nextNumber}`,
      display_order: nextNumber,
      question_text: "",
      student_instructions: "Answer the question in the space provided.",
      question_type: "short_answer",
      difficulty: "medium",
      marks: 2,
      time_limit_minutes: 2,
      assessment_objective: "AO1 knowledge",
      command_word: "state",
      syllabus_content: "",
      syllabus_skill: "",
      context: "",
      answer_space_type: "paragraph",
      answer_space_lines: 4,
      answer_space_placeholder: "Type your answer...",
      model_answer: "",
      marking_points: [],
      accepted_keywords: [],
      rejected_phrases: [],
      common_mistakes: [],
      say_this_not_that: [],
      answer_checking_rules: [],
      exam_skill_tested: "",
      explanation: "",
      formula_required: false,
      formula_reference: "",
      diagram_required: false,
      visual_prompt: "",
      visual_type: "none",
      visual_svg: "",
      visual_image_url: "",
      visual_labels: [],
      question_format: "single",
      question_stem: "",
      question_parts: [],
      stem_table: null,
      status: "draft",
      created_by: user?.id || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("zscribe_questions").insert(row).select().single();

    if (error) {
      toast.error(error.message);
      return;
    }

    setQuestions((prev) => sortQuestions([...prev, data]));
    setSelectedQuestionId(data.id);
    toast.success(`Manual Question ${nextNumber} added`);
    refreshList();
  };

  const deleteQuestion = async () => {
    if (!selectedQuestion?.id) return;
    if (!confirm("Delete this question?")) return;

    const { error } = await supabase.from("zscribe_questions").delete().eq("id", selectedQuestion.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    const next = questions.filter((q) => q.id !== selectedQuestion.id);
    setQuestions(next);
    setSelectedQuestionId(next[0]?.id || "");
    toast.success("Deleted");
    refreshList();
  };

  if (loading) return null;
  if (!canView) return <Navigate to="/" replace />;

  return (
    <LivingLayout>
      <div className="mx-auto w-full max-w-6xl px-3 sm:px-4 py-4 sm:py-6 space-y-4">
        <header className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="rounded-xl bg-primary/15 p-2">
              <HelpCircle className="h-5 w-5 text-primary" />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold">Questions Studio</h1>
              <p className="text-xs text-muted-foreground">
                Build exam-style questions with stems, parts, visuals, answer spaces and marking.
              </p>
            </div>
          </div>

          <Link to="/admin/summary-studio">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              Summary Studio
            </Button>
          </Link>
        </header>

        {!canEdit && (
          <Card>
            <CardContent className="pt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4 text-destructive" />
              You can view, but you cannot edit.
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Select content
            </CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <Select value={subjectKey} onValueChange={setSubjectKey}>
              <SelectTrigger>
                <SelectValue placeholder="Subject" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SUBJECTS_DATA).map(([key, s]) => (
                  <SelectItem key={key} value={key}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={topicId} onValueChange={setTopicId} disabled={!subject}>
              <SelectTrigger>
                <SelectValue placeholder="Topic" />
              </SelectTrigger>
              <SelectContent>
                {subject?.topics.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={subtopic} onValueChange={setSubtopic} disabled={!topic}>
              <SelectTrigger>
                <SelectValue placeholder="Subtopic" />
              </SelectTrigger>
              <SelectContent>
                {topic?.subtopics.map((st) => (
                  <SelectItem key={st} value={st}>
                    {st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {subtopic && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Add more questions</CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Count means new questions to add. Existing 5 + generate 20 = Question 6–25.
              </p>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                />

                <Select value={includeVisuals ? "yes" : "no"} onValueChange={(v) => setIncludeVisuals(v === "yes")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yes">Visuals if useful</SelectItem>
                    <SelectItem value="no">No visuals</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={difficultyMix} onValueChange={setDifficultyMix}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exam-style">Exam-style mix</SelectItem>
                    <SelectItem value="balanced">Balanced</SelectItem>
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={questionType} onValueChange={setQuestionType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mixed">Mixed</SelectItem>
                    <SelectItem value="short_answer">Short answer</SelectItem>
                    <SelectItem value="structured">Structured</SelectItem>
                    <SelectItem value="calculation">Calculation</SelectItem>
                    <SelectItem value="diagram_labeling">Diagram labelling</SelectItem>
                    <SelectItem value="data_response">Data response</SelectItem>
                    <SelectItem value="practical">Practical</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button onClick={generateQuestions} disabled={busy || !canEdit} className="gap-1.5">
                  {busy ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Generate more
                </Button>

                <Button variant="outline" onClick={addManualQuestion} disabled={!canEdit} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Add manually
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {user?.email?.toLowerCase() === "saggyphiri@outlook.com" && lastDebug && (
          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-primary" /> Super-admin debug
              </CardTitle>
            </CardHeader>

            <CardContent className="text-[11px] font-mono grid grid-cols-2 md:grid-cols-3 gap-2">
              <div>
                requested: <b>{lastDebug.requestedCount}</b>
              </div>
              <div>
                returned: <b>{lastDebug.count}</b>
              </div>
              <div>
                total: <b>{lastDebug.totalCount ?? "—"}</b>
              </div>
              <div>
                range: <b>{lastDebug.startNumber ? `${lastDebug.startNumber}–${lastDebug.endNumber}` : "—"}</b>
              </div>
              <div>
                loaded UI: <b>{lastDebug.loadedInUI ?? questions.length}</b>
              </div>
              <div className="truncate">model: {lastDebug.model}</div>
              <div className="col-span-2 truncate">provider: {lastDebug.provider}</div>
              <div className="col-span-3 truncate">
                {lastDebug.subject} › {lastDebug.topic} › {lastDebug.subtopic}
              </div>
            </CardContent>
          </Card>
        )}

        {busy && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <RefreshCcw className="h-4 w-4 animate-spin" /> Generating new questions…
            </CardContent>
          </Card>
        )}

        {questions.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
            <Card className="h-fit">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Questions</CardTitle>
              </CardHeader>

              <CardContent className="space-y-2">
                <Select value={selectedQuestionId || questions[0]?.id} onValueChange={setSelectedQuestionId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose question" />
                  </SelectTrigger>
                  <SelectContent>
                    {questions.map((q, index) => {
                      const number = getQuestionNumber(q, index + 1);

                      return (
                        <SelectItem key={q.id} value={q.id}>
                          Question {number} · {q.marks || 1} marks
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>

                <div className="hidden lg:block space-y-2 max-h-[600px] overflow-y-auto">
                  {questions.map((q, index) => {
                    const number = getQuestionNumber(q, index + 1);

                    return (
                      <button
                        key={q.id}
                        onClick={() => setSelectedQuestionId(q.id)}
                        className={`w-full text-left rounded-xl border p-3 text-xs transition ${
                          selectedQuestion?.id === q.id ? "border-primary bg-primary/10" : "hover:bg-secondary"
                        }`}
                      >
                        <div className="font-semibold truncate">Question {number}</div>

                        <p className="mt-1 line-clamp-2 text-muted-foreground">
                          {q.question_stem || q.question_text || "No text yet"}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-1">
                          <Badge variant="secondary" className="text-[10px]">
                            {q.marks} marks
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {q.status}
                          </Badge>
                          {q.question_format === "stem_parts" && (
                            <Badge variant="outline" className="text-[10px]">
                              stem + parts
                            </Badge>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {selectedQuestion && (
              <QuestionEditor
                question={selectedQuestion}
                canEdit={canEdit}
                saving={saving}
                onSave={saveQuestion}
                onDelete={deleteQuestion}
                onStatus={setStatus}
              />
            )}
          </div>
        )}

        {subtopic && questions.length === 0 && !busy && (
          <Card>
            <CardContent className="py-8 text-center space-y-2">
              <HelpCircle className="h-10 w-10 mx-auto text-muted-foreground" />
              <h3 className="font-semibold">No questions yet</h3>
              <p className="text-sm text-muted-foreground">Generate questions or add one manually.</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Browse all questions</CardTitle>
          </CardHeader>

          <CardContent className="space-y-2">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="needs_review">Needs review</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>

            <div className="max-h-80 overflow-y-auto space-y-1">
              {allQuestions.map((q) => (
                <button
                  key={q.id}
                  onClick={() => {
                    const subjEntry = Object.entries(SUBJECTS_DATA).find(([_, s]) => s.name === q.subject);
                    if (!subjEntry) return;

                    const topicEntry = subjEntry[1].topics.find((t) => t.name === q.topic);
                    if (!topicEntry) return;

                    setPendingQuestionId(q.id);
                    setSubjectKey(subjEntry[0]);
                    setTopicId(topicEntry.id);
                    setSubtopic(q.subtopic);
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {q.subject} · {q.subtopic}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {q.status}
                    </Badge>
                  </div>

                  <p className="truncate text-muted-foreground">
                    {q.question_title || `Question ${q.display_order || ""}`}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </LivingLayout>
  );
};

const QuestionEditor = ({
  question,
  canEdit,
  saving,
  onSave,
  onDelete,
  onStatus,
}: {
  question: any;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Record<string, any>) => void;
  onDelete: () => void;
  onStatus: (status: QuestionStatus) => void;
}) => {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center justify-between gap-2">
          <span className="truncate">{question.question_title || "Question"}</span>
          <Badge variant="outline">{question.status}</Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        <Tabs defaultValue="preview">
          <TabsList className="w-full grid grid-cols-2 sm:grid-cols-5 h-auto">
            <TabsTrigger value="preview" className="text-xs">
              Preview
            </TabsTrigger>
            <TabsTrigger value="question" className="text-xs">
              Question
            </TabsTrigger>
            <TabsTrigger value="answer" className="text-xs">
              Answer Space
            </TabsTrigger>
            <TabsTrigger value="marking" className="text-xs">
              Marking
            </TabsTrigger>
            <TabsTrigger value="visual" className="text-xs">
              Visual
            </TabsTrigger>
          </TabsList>

          <TabsContent value="preview" className="pt-3">
            <PracticeCardPreview question={question} />
          </TabsContent>

          <TabsContent value="question" className="space-y-3 pt-3">
            <FieldText
              label="Question title"
              value={question.question_title || ""}
              onSave={(v) => onSave({ question_title: v })}
              disabled={!canEdit}
            />

            <SmallSelect
              label="Question format"
              value={question.question_format || "single"}
              options={["single", "stem_parts"]}
              onChange={(v) => onSave({ question_format: v })}
              disabled={!canEdit}
            />

            <FieldText
              label="Question stem / shared context"
              value={question.question_stem || ""}
              onSave={(v) => onSave({ question_stem: v })}
              textarea
              disabled={!canEdit}
            />
            <FieldText
              label="Question text / legacy fallback"
              value={question.question_text || ""}
              onSave={(v) => onSave({ question_text: v })}
              textarea
              disabled={!canEdit}
            />

            <JsonField
              label="Stem table"
              value={question.stem_table || null}
              onSave={(v) => onSave({ stem_table: v })}
              disabled={!canEdit}
            />

            <JsonField
              label="Question parts: (a), (b), (c)"
              value={question.question_parts || []}
              onSave={(v) =>
                onSave({
                  question_parts: v,
                  question_format: Array.isArray(v) && v.length ? "stem_parts" : question.question_format,
                })
              }
              disabled={!canEdit}
            />

            <FieldText
              label="Student instructions"
              value={question.student_instructions || "Answer the question in the space provided."}
              onSave={(v) => onSave({ student_instructions: v })}
              textarea
              disabled={!canEdit}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              <SmallSelect
                label="Type"
                value={question.question_type || "short_answer"}
                options={[
                  "short_answer",
                  "structured",
                  "calculation",
                  "diagram_labeling",
                  "data_response",
                  "practical",
                  "essay",
                  "multiple_choice",
                ]}
                onChange={(v) => onSave({ question_type: v })}
                disabled={!canEdit}
              />

              <SmallSelect
                label="Difficulty"
                value={question.difficulty || "medium"}
                options={["easy", "medium", "hard", "challenge"]}
                onChange={(v) => onSave({ difficulty: v })}
                disabled={!canEdit}
              />

              <NumberField
                label="Marks"
                value={question.marks || 1}
                onSave={(v) => onSave({ marks: v })}
                disabled={!canEdit}
              />
              <NumberField
                label="Minutes"
                value={question.time_limit_minutes || 1}
                onSave={(v) => onSave({ time_limit_minutes: v })}
                disabled={!canEdit}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <SmallSelect
                label="Command word"
                value={question.command_word || "state"}
                options={[
                  "state",
                  "define",
                  "describe",
                  "explain",
                  "compare",
                  "suggest",
                  "calculate",
                  "evaluate",
                  "identify",
                  "label",
                ]}
                onChange={(v) => onSave({ command_word: v })}
                disabled={!canEdit}
              />

              <SmallSelect
                label="Assessment objective"
                value={question.assessment_objective || "AO1 knowledge"}
                options={["AO1 knowledge", "AO2 application", "AO3 analysis/practical"]}
                onChange={(v) => onSave({ assessment_objective: v })}
                disabled={!canEdit}
              />
            </div>

            <FieldText
              label="Syllabus content"
              value={question.syllabus_content || ""}
              onSave={(v) => onSave({ syllabus_content: v })}
              textarea
              disabled={!canEdit}
            />
            <FieldText
              label="Syllabus skill"
              value={question.syllabus_skill || ""}
              onSave={(v) => onSave({ syllabus_skill: v })}
              textarea
              disabled={!canEdit}
            />
            <FieldText
              label="Context"
              value={question.context || ""}
              onSave={(v) => onSave({ context: v })}
              textarea
              disabled={!canEdit}
            />
          </TabsContent>

          <TabsContent value="answer" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect
                label="Answer space type"
                value={question.answer_space_type || "paragraph"}
                options={["short_text", "paragraph", "lines", "working_space", "table", "diagram"]}
                onChange={(v) => onSave({ answer_space_type: v })}
                disabled={!canEdit}
              />

              <NumberField
                label="Answer lines"
                value={question.answer_space_lines || 4}
                onSave={(v) => onSave({ answer_space_lines: v })}
                disabled={!canEdit}
              />
            </div>

            <FieldText
              label="Placeholder"
              value={question.answer_space_placeholder || "Type your answer..."}
              onSave={(v) => onSave({ answer_space_placeholder: v })}
              disabled={!canEdit}
            />
            <PracticeCardPreview question={question} />
          </TabsContent>

          <TabsContent value="marking" className="space-y-3 pt-3">
            <FieldText
              label="Model answer"
              value={question.model_answer || ""}
              onSave={(v) => onSave({ model_answer: v })}
              textarea
              disabled={!canEdit}
            />
            <JsonField
              label="Marking points"
              value={question.marking_points || []}
              onSave={(v) => onSave({ marking_points: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Accepted keywords"
              value={question.accepted_keywords || []}
              onSave={(v) => onSave({ accepted_keywords: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Rejected phrases"
              value={question.rejected_phrases || []}
              onSave={(v) => onSave({ rejected_phrases: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Common mistakes"
              value={question.common_mistakes || []}
              onSave={(v) => onSave({ common_mistakes: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Say this, not that"
              value={question.say_this_not_that || []}
              onSave={(v) => onSave({ say_this_not_that: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Answer checking rules"
              value={question.answer_checking_rules || []}
              onSave={(v) => onSave({ answer_checking_rules: v })}
              disabled={!canEdit}
            />
            <FieldText
              label="Explanation after marking"
              value={question.explanation || ""}
              onSave={(v) => onSave({ explanation: v })}
              textarea
              disabled={!canEdit}
            />
          </TabsContent>

          <TabsContent value="visual" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect
                label="Diagram required?"
                value={question.diagram_required ? "yes" : "no"}
                options={["no", "yes"]}
                onChange={(v) => onSave({ diagram_required: v === "yes" })}
                disabled={!canEdit}
              />

              <SmallSelect
                label="Visual type"
                value={question.visual_type || "none"}
                options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram", "comparison"]}
                onChange={(v) => onSave({ visual_type: v })}
                disabled={!canEdit}
              />
            </div>

            <FieldText
              label="Visual prompt"
              value={question.visual_prompt || ""}
              onSave={(v) => onSave({ visual_prompt: v })}
              textarea
              disabled={!canEdit}
            />

            <Button
              size="sm"
              variant="outline"
              disabled={!canEdit}
              className="gap-1.5"
              onClick={async () => {
                if (!question.visual_prompt) {
                  toast.error("Add a visual prompt first");
                  return;
                }

                const t = toast.loading("Regenerating diagram…");

                const { data, error } = await supabase.functions.invoke("generate-diagram", {
                  body: {
                    prompt: question.visual_prompt,
                    subject: question.subject,
                    topic: question.topic,
                    subtopic: question.subtopic,
                    visualType: question.visual_type && question.visual_type !== "none" ? question.visual_type : "auto",
                    forceRegenerate: true,
                    saveToVisuals: false,
                  },
                });

                toast.dismiss(t);

                if (error || data?.error) {
                  toast.error(data?.error || error?.message || "Failed");
                  return;
                }

                onSave({
                  visual_svg: data.svgCode,
                  visual_image_url: data.imageUrl,
                  visual_labels: data.labels || [],
                  visual_type: data.visualType,
                  diagram_required: true,
                });

                toast.success(`Generated via ${data.provider}`);
              }}
            >
              <RefreshCcw className="h-3.5 w-3.5" /> Regenerate diagram
            </Button>

            <FieldText
              label="Visual image URL"
              value={question.visual_image_url || ""}
              onSave={(v) => onSave({ visual_image_url: v })}
              disabled={!canEdit}
            />
            <JsonField
              label="Visual labels"
              value={question.visual_labels || []}
              onSave={(v) => onSave({ visual_labels: v })}
              disabled={!canEdit}
            />
            <SvgField value={question.visual_svg || ""} onSave={(v) => onSave({ visual_svg: v })} disabled={!canEdit} />
          </TabsContent>
        </Tabs>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t pt-3">
          <Button
            variant="outline"
            onClick={() => onStatus("approved")}
            disabled={!canEdit || saving}
            className="gap-1.5"
          >
            <CheckCircle2 className="h-4 w-4" />
            Approve
          </Button>

          <Button onClick={() => onStatus("published")} disabled={!canEdit || saving}>
            Publish
          </Button>

          <Button variant="outline" onClick={() => onStatus("draft")} disabled={!canEdit || saving}>
            Draft
          </Button>

          <Button variant="destructive" onClick={onDelete} disabled={!canEdit || saving} className="gap-1.5">
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

const PracticeCardPreview = ({ question }: { question: any }) => {
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const parts = Array.isArray(question.question_parts) ? question.question_parts : [];
  const totalSteps = question.question_format === "stem_parts" && parts.length ? parts.length + 1 : 1;
  const answeredCount = Object.values(answers).filter((v) => String(v || "").trim().length > 0).length;
  const progress = Math.min(100, Math.round((answeredCount / Math.max(1, parts.length || 1)) * 100));

  return (
    <div className="rounded-[2rem] border border-primary/20 bg-gradient-to-br from-slate-950 via-slate-900 to-primary/30 shadow-2xl overflow-hidden text-white">
      <div className="relative p-4 sm:p-5 space-y-4">
        <div className="absolute -top-16 -right-12 h-40 w-40 rounded-full bg-primary/30 blur-3xl" />
        <div className="absolute -bottom-20 -left-10 h-44 w-44 rounded-full bg-cyan-400/20 blur-3xl" />

        <div className="relative flex items-start gap-3">
          <div className="h-12 w-12 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center shadow-lg">
            <Award className="h-6 w-6 text-amber-300" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-white/10 text-white border-white/10 hover:bg-white/10">Focus Mode</Badge>
              <Badge className="bg-amber-400/20 text-amber-200 border-amber-300/20 hover:bg-amber-400/20">
                <Flame className="h-3 w-3 mr-1" /> 7 day streak
              </Badge>
            </div>

            <h3 className="mt-2 font-black text-lg sm:text-xl leading-tight truncate">
              {question.subtopic || "Subtopic Practice"}
            </h3>

            <p className="text-xs text-white/60 truncate">
              {question.subject} • {question.topic}
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] text-white/60">XP</div>
            <div className="font-black text-amber-300">+125</div>
          </div>
        </div>

        <div className="relative grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/60">
              <Zap className="h-3 w-3" /> Marks
            </div>
            <div className="font-bold">{question.marks || 1}</div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/60">
              <Target className="h-3 w-3" /> Level
            </div>
            <div className="font-bold capitalize truncate">{question.difficulty || "medium"}</div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/60">
              <FileText className="h-3 w-3" /> Steps
            </div>
            <div className="font-bold">{totalSteps}</div>
          </div>
        </div>

        <div className="relative space-y-1">
          <div className="flex justify-between text-[11px] text-white/60">
            <span>Answer progress</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-primary to-cyan-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="bg-background text-foreground rounded-t-[2rem] p-3 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="gap-1">
            <Eye className="h-3 w-3" /> Practice preview
          </Badge>

          <Badge variant="outline">{question.question_title || "Question"}</Badge>

          {question.question_format === "stem_parts" && <Badge variant="outline">Stem + parts</Badge>}
        </div>

        <MultipartQuestionRenderer
          question={question}
          answers={answers}
          onAnswerChange={(id, v) => setAnswers((prev) => ({ ...prev, [id]: v }))}
          onSubmit={() => toast.info("Preview only — submit is disabled here.")}
        />
      </div>
    </div>
  );
};

const FieldText = ({ label, value, onSave, textarea, disabled }: any) => {
  const [v, setV] = useState(value);

  useEffect(() => setV(value), [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      {textarea ? (
        <Textarea value={v} onChange={(e) => setV(e.target.value)} className="min-h-[100px]" disabled={disabled} />
      ) : (
        <Input value={v} onChange={(e) => setV(e.target.value)} disabled={disabled} />
      )}
      <Button size="sm" onClick={() => onSave(v)} disabled={disabled} className="h-8 w-full sm:w-auto gap-1.5 text-xs">
        <Save className="h-3.5 w-3.5" />
        Save
      </Button>
    </div>
  );
};

const NumberField = ({ label, value, onSave, disabled }: any) => {
  const [v, setV] = useState(value);

  useEffect(() => setV(value), [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <Input type="number" value={v} onChange={(e) => setV(Number(e.target.value))} disabled={disabled} />
      <Button size="sm" onClick={() => onSave(v)} disabled={disabled} className="h-8 w-full sm:w-auto gap-1.5 text-xs">
        <Save className="h-3.5 w-3.5" />
        Save
      </Button>
    </div>
  );
};

const SmallSelect = ({ label, value, options, onChange, disabled }: any) => (
  <div className="space-y-2">
    <p className="text-xs font-semibold text-muted-foreground">{label}</p>
    <Select value={value || options[0]} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option: string) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

const JsonField = ({ label, value, onSave, disabled }: any) => {
  const [text, setText] = useState(JSON.stringify(value ?? [], null, 2));
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setText(JSON.stringify(value ?? [], null, 2));
    setErr(null);
  }, [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="font-mono text-[11px] min-h-[130px]"
        disabled={disabled}
      />
      {err && <p className="text-xs text-destructive">{err}</p>}
      <Button
        size="sm"
        disabled={disabled}
        className="h-8 w-full sm:w-auto gap-1.5 text-xs"
        onClick={() => {
          try {
            const parsed = JSON.parse(text);
            setErr(null);
            onSave(parsed);
          } catch (e: any) {
            setErr(e.message);
          }
        }}
      >
        <Save className="h-3.5 w-3.5" />
        Save JSON
      </Button>
    </div>
  );
};

const SvgField = ({ value, onSave, disabled }: any) => {
  const [v, setV] = useState(value);

  useEffect(() => setV(value), [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">SVG code</p>
      <Textarea
        value={v}
        onChange={(e) => setV(e.target.value)}
        className="font-mono text-[11px] min-h-[160px]"
        disabled={disabled}
        placeholder="<svg viewBox='0 0 800 500'>...</svg>"
      />
      <Button size="sm" disabled={disabled} onClick={() => onSave(v)} className="h-8 w-full sm:w-auto gap-1.5 text-xs">
        <Save className="h-3.5 w-3.5" />
        Save SVG
      </Button>
      {v && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: v }} />
        </div>
      )}
    </div>
  );
};

export default QuestionsStudio;
