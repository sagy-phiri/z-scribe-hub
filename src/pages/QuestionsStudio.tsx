import { useEffect, useState } from "react";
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
import { formatQuestionText, getQuestionTextClass, isLongQuestion } from "@/lib/questionFormat";
import {
  HelpCircle,
  Sparkles,
  RefreshCcw,
  Save,
  Eye,
  CheckCircle2,
  Trash2,
  Plus,
  Shield,
  Target,
  X,
  RotateCcw,
  Zap,
  Flame,
  Award,
  FileText,
} from "lucide-react";

type QuestionStatus = "draft" | "needs_review" | "approved" | "published";

const QuestionsStudio = () => {
  const { user } = useAuth();
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();

  const [subjectKey, setSubjectKey] = useState("biology");
  const [topicId, setTopicId] = useState("");
  const [subtopic, setSubtopic] = useState("");

  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>("");
  const [allQuestions, setAllQuestions] = useState<any[]>([]);

  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("all");

  const [count, setCount] = useState(5);
  const [difficultyMix, setDifficultyMix] = useState("exam-style");
  const [questionType, setQuestionType] = useState("mixed");
  const [includeVisuals, setIncludeVisuals] = useState(true);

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
  }, [subjectKey]);

  useEffect(() => {
    setSubtopic("");
    setQuestions([]);
    setSelectedQuestionId("");
  }, [topicId]);

  useEffect(() => {
    if (!subjectName || !topicName || !subtopic) return;
    loadQuestions();
  }, [subjectName, topicName, subtopic]);

  useEffect(() => {
    if (canView) refreshList();
  }, [canView, filter]);

  const loadQuestions = async () => {
    const { data, error } = await supabase
      .from("zscribe_questions")
      .select("*")
      .eq("subject", subjectName)
      .eq("topic", topicName)
      .eq("subtopic", subtopic)
      .order("created_at", { ascending: false });

    if (error) {
      toast.error(error.message);
      return;
    }

    const rows = data || [];
    setQuestions(rows);
    setSelectedQuestionId(rows[0]?.id || "");
  };

  const refreshList = async () => {
    let q = supabase
      .from("zscribe_questions")
      .select("id,subject,topic,subtopic,question_title,difficulty,marks,status,updated_at")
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

  const [lastDebug, setLastDebug] = useState<any>(null);

  const generateQuestions = async () => {
    if (!subjectName || !topicName || !subtopic) {
      toast.error("Pick subject, topic, and subtopic first");
      return;
    }

    const safeCount = Math.max(1, Math.min(20, Number(count) || 1));

    setBusy(true);
    // Clear stale questions immediately so old ones do not remain visible
    setQuestions([]);
    setSelectedQuestionId("");

    const { data, error } = await supabase.functions.invoke("generate-questions", {
      body: {
        subject: subjectName,
        topic: topicName,
        subtopic,
        count: safeCount,
        difficultyMix,
        questionType,
        includeVisuals,
        force: true,
      },
    });

    setBusy(false);

    if (error || data?.error) {
      toast.error(data?.error || error?.message || "Generation failed");
      return;
    }

    setLastDebug({
      requestedCount: data?.requestedCount,
      count: data?.count,
      provider: data?.provider,
      model: data?.model,
      subject: subjectName,
      topic: topicName,
      subtopic,
    });

    if (data?.questions?.length) {
      // Use returned questions immediately, then reload from DB filtered by exact tuple
      setQuestions(data.questions);
      setSelectedQuestionId(data.questions[0]?.id || "");
      toast.success(`Generated ${data.questions.length} question(s)`);
      // Reload from DB to ensure we only show this subtopic's rows
      await loadQuestions();
      refreshList();
      return;
    }

    toast.info("No questions returned");
    loadQuestions();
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

    setQuestions((prev) => prev.map((q) => (q.id === data.id ? data : q)));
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

    const nextNumber = questions.length + 1;

    const row = {
      subject: subjectName,
      topic: topicName,
      subtopic,
      question_title: `Question ${nextNumber}`,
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
      status: "draft",
      created_by: user?.id || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("zscribe_questions").insert(row).select().single();

    if (error) {
      toast.error(error.message);
      return;
    }

    setQuestions([data, ...questions]);
    setSelectedQuestionId(data.id);
    toast.success("Manual question added");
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
                Create questions that look and behave like the real practice card.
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
              <CardTitle className="text-sm">Generate questions</CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">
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
                  Generate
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
              <div>requested: <b>{lastDebug.requestedCount}</b></div>
              <div>returned: <b>{lastDebug.count}</b></div>
              <div>loaded in UI: <b>{questions.length}</b></div>
              <div className="col-span-2 truncate">provider: {lastDebug.provider}</div>
              <div className="truncate">model: {lastDebug.model}</div>
              <div className="col-span-3 truncate">{lastDebug.subject} › {lastDebug.topic} › {lastDebug.subtopic}</div>
            </CardContent>
          </Card>
        )}

        {busy && questions.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <RefreshCcw className="h-4 w-4 animate-spin" /> Generating fresh questions…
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
                    {questions.map((q, index) => (
                      <SelectItem key={q.id} value={q.id}>
                        Q{index + 1}: {q.question_title || `Question ${index + 1}`} · {q.marks || 1} marks
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="hidden lg:block space-y-2 max-h-[600px] overflow-y-auto">
                  {questions.map((q, index) => (
                    <button
                      key={q.id}
                      onClick={() => setSelectedQuestionId(q.id)}
                      className={`w-full text-left rounded-xl border p-3 text-xs transition ${
                        selectedQuestion?.id === q.id ? "border-primary bg-primary/10" : "hover:bg-secondary"
                      }`}
                    >
                      <div className="font-semibold truncate">
                        Q{index + 1}. {q.question_title || `Question ${index + 1}`}
                      </div>

                      <p className="mt-1 line-clamp-2 text-muted-foreground">{q.question_text || "No text yet"}</p>

                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">
                          {q.marks} marks
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {q.status}
                        </Badge>
                      </div>
                    </button>
                  ))}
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

        {subtopic && questions.length === 0 && (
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

                    setSubjectKey(subjEntry[0]);
                    setTopicId(topicEntry.id);
                    setSubtopic(q.subtopic);
                    setSelectedQuestionId(q.id);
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

                  <p className="truncate text-muted-foreground">{q.question_title}</p>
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

            <FieldText
              label="Question text"
              value={question.question_text || ""}
              onSave={(v) => onSave({ question_text: v })}
              textarea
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
                options={["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"]}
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
                options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram"]}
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
                if (!question.visual_prompt) { toast.error("Add a visual prompt first"); return; }
                const t = toast.loading("Regenerating diagram…");
                const { data, error } = await supabase.functions.invoke("generate-diagram", {
                  body: {
                    prompt: question.visual_prompt,
                    subject: question.subject, topic: question.topic, subtopic: question.subtopic,
                    visualType: question.visual_type && question.visual_type !== "none" ? question.visual_type : "auto",
                    forceRegenerate: true, saveToVisuals: false,
                  },
                });
                toast.dismiss(t);
                if (error || data?.error) { toast.error(data?.error || error?.message || "Failed"); return; }
                onSave({ visual_svg: data.svgCode, visual_image_url: data.imageUrl, visual_labels: data.labels || [], visual_type: data.visualType });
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
  const [answer, setAnswer] = useState("");

  return (
    <div className="rounded-3xl border border-white/10 bg-[#151821] shadow-2xl overflow-hidden text-white">
      <div className="p-4 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-2xl bg-primary/20 flex items-center justify-center">
            <Award className="h-6 w-6 text-primary" />
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-lg truncate">{question.subtopic || "Subtopic"}</h3>
            <p className="text-xs text-slate-400">Focus Mode • Practice</p>
          </div>

          <div className="flex items-center gap-3 text-slate-300">
            <button className="flex items-center gap-1 text-sm">
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
            <X className="h-5 w-5" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          <span className="flex items-center gap-1 text-primary font-bold">
            <Zap className="h-4 w-4" /> 0 XP
          </span>
          <span className="flex items-center gap-1 text-orange-400 font-bold">
            <Flame className="h-4 w-4" /> 0 streak
          </span>
          <span className="text-slate-400">0/0 correct</span>
        </div>

        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full w-0 bg-primary" />
        </div>
      </div>

      <div className="border-t border-white/5 p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Badge className="rounded-full bg-primary/20 text-primary hover:bg-primary/20">
            {question.question_title || "Question 1"}
          </Badge>

          <div className="flex gap-2">
            <Badge className="rounded-full bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/20">
              {question.difficulty || "Easy"}
            </Badge>
            <Badge className="rounded-full bg-primary/20 text-primary hover:bg-primary/20">
              {question.marks || 1} marks
            </Badge>
          </div>
        </div>

        <div className="rounded-2xl bg-blue-500/10 border border-blue-500/30 px-4 py-3 text-blue-300 text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4" />
          {question.syllabus_content || `${question.subject || "Subject"} • ${question.topic || "Topic"}`}
        </div>

        {question.visual_svg && (
          <div className="rounded-2xl border border-white/10 bg-white p-3 overflow-auto">
            <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
          </div>
        )}

        {!question.visual_svg && question.visual_image_url && (
          <img
            src={question.visual_image_url}
            alt="Question visual"
            className="rounded-2xl border border-white/10 bg-white w-full object-contain"
          />
        )}

        {(() => {
          const raw = question.question_text || "Question text will appear here.";
          const formatted = formatQuestionText(raw);
          const sizeCls = getQuestionTextClass(raw);
          const long = isLongQuestion(raw);
          return (
            <div
              className={`rounded-2xl bg-[#171b26] border border-white/5 px-3 sm:px-5 py-4 sm:py-6 ${long ? "max-h-72 overflow-y-auto" : ""}`}
            >
              <p className={`text-left whitespace-pre-wrap font-semibold ${sizeCls}`}>
                {formatted}
              </p>
            </div>
          );
        })()}

        {question.student_instructions && <p className="text-xs text-slate-400">{question.student_instructions}</p>}

        <AnswerInput question={question} value={answer} onChange={setAnswer} />

        <Button
          className="w-full h-12 rounded-2xl bg-primary hover:bg-primary/90 text-white font-bold gap-2"
          disabled={!answer.trim()}
        >
          <Zap className="h-5 w-5" />
          Submit Answer
        </Button>
      </div>
    </div>
  );
};

const AnswerInput = ({
  question,
  value,
  onChange,
}: {
  question: any;
  value: string;
  onChange: (v: string) => void;
}) => {
  const type = question.answer_space_type || "paragraph";
  const lines = Math.max(Number(question.answer_space_lines || 4), 1);
  const placeholder = question.answer_space_placeholder || "Type your answer...";

  if (type === "short_text") {
    return (
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-14 rounded-2xl border-white/5 bg-[#10131c] text-white placeholder:text-slate-400"
      />
    );
  }

  if (type === "working_space") {
    return (
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Show your working..."
        className="rounded-2xl border-white/5 bg-[#10131c] text-white placeholder:text-slate-400"
        style={{ minHeight: `${Math.max(lines * 32, 140)}px` }}
      />
    );
  }

  if (type === "diagram") {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-[#10131c] p-6 text-center text-slate-400">
        Student diagram space
      </div>
    );
  }

  return (
    <Textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="rounded-2xl border-white/5 bg-[#10131c] text-white placeholder:text-slate-400"
      style={{ minHeight: `${Math.max(lines * 32, 140)}px` }}
    />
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
