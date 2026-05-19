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
  Brain,
  Target,
  FileText,
} from "lucide-react";

type QuestionStatus = "draft" | "needs_review" | "approved" | "published";

type QuestionFieldKey =
  | "marking_points"
  | "accepted_keywords"
  | "rejected_phrases"
  | "common_mistakes"
  | "say_this_not_that"
  | "visual_labels";

const QuestionsStudio = () => {
  const { user } = useAuth();
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();

  const [subjectKey, setSubjectKey] = useState<string>("biology");
  const [topicId, setTopicId] = useState<string>("");
  const [subtopic, setSubtopic] = useState<string>("");

  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  const [count, setCount] = useState<number>(5);
  const [difficultyMix, setDifficultyMix] = useState<string>("exam-style");
  const [questionType, setQuestionType] = useState<string>("mixed");
  const [includeVisuals, setIncludeVisuals] = useState<boolean>(true);

  const [allQuestions, setAllQuestions] = useState<any[]>([]);
  const [showPreview, setShowPreview] = useState(false);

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
    setSelectedQuestionId(null);
  }, [subjectKey]);

  useEffect(() => {
    setSubtopic("");
    setQuestions([]);
    setSelectedQuestionId(null);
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
    setSelectedQuestionId(rows[0]?.id || null);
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

  const generateQuestions = async (force = true) => {
    if (!subjectName || !topicName || !subtopic) {
      toast.error("Pick subject, topic, and subtopic first");
      return;
    }

    setBusy(true);

    const { data, error } = await supabase.functions.invoke("generate-questions", {
      body: {
        subject: subjectName,
        topic: topicName,
        subtopic,
        count,
        difficultyMix,
        questionType,
        includeVisuals,
        force,
      },
    });

    setBusy(false);

    if (error || data?.error) {
      toast.error(data?.error || error?.message || "Question generation failed");
      return;
    }

    if (data?.questions?.length) {
      setQuestions(data.questions);
      setSelectedQuestionId(data.questions[0]?.id || null);
      toast.success(`Generated ${data.questions.length} questions`);
      refreshList();
      return;
    }

    toast.info(data?.message || "No new questions returned");
    loadQuestions();
  };

  const saveQuestion = async (id: string, patch: Record<string, any>) => {
    setSavingId(id);

    const { data, error } = await supabase
      .from("zscribe_questions")
      .update({
        ...patch,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    setSavingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    setQuestions((prev) => prev.map((q) => (q.id === id ? data : q)));
    toast.success("Question saved");
    refreshList();
  };

  const setStatus = async (id: string, status: QuestionStatus) => {
    const patch: Record<string, any> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if ((status === "approved" || status === "published") && user?.id) {
      patch.approved_by = user.id;
    }

    await saveQuestion(id, patch);
  };

  const deleteQuestion = async (id: string) => {
    if (!confirm("Delete this question?")) return;

    const { error } = await supabase.from("zscribe_questions").delete().eq("id", id);

    if (error) {
      toast.error(error.message);
      return;
    }

    const next = questions.filter((q) => q.id !== id);
    setQuestions(next);
    setSelectedQuestionId(next[0]?.id || null);
    toast.success("Question deleted");
    refreshList();
  };

  const addManualQuestion = async () => {
    if (!subjectName || !topicName || !subtopic) {
      toast.error("Pick subject, topic, and subtopic first");
      return;
    }

    const row = {
      subject: subjectName,
      topic: topicName,
      subtopic,
      question_title: `${subtopic} Manual Question`,
      question_text: "",
      question_type: "short_answer",
      difficulty: "medium",
      marks: 2,
      time_limit_minutes: 2,
      assessment_objective: "AO1 knowledge",
      command_word: "state",
      syllabus_skill: "",
      context: "",
      model_answer: "",
      marking_points: [],
      accepted_keywords: [],
      rejected_phrases: [],
      common_mistakes: [],
      say_this_not_that: [],
      exam_skill_tested: "",
      explanation: "",
      hint: "",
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

  if (loading) return null;

  if (!canView) {
    return <Navigate to="/" replace />;
  }

  return (
    <LivingLayout>
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <header className="flex items-center gap-3 flex-wrap">
          <div className="bg-primary/15 rounded-xl p-2.5">
            <HelpCircle className="h-5 w-5 text-primary" />
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-heading font-bold">Questions Studio</h1>
            <p className="text-xs text-muted-foreground">
              Generate, edit, approve, and publish examiner-style Z-Scribe questions one subtopic at a time.
            </p>
          </div>

          <Link to="/admin/summary-studio">
            <Button variant="outline" size="sm">
              Summary Studio
            </Button>
          </Link>
        </header>

        {!canEdit && (
          <Card>
            <CardContent className="pt-4 flex items-center gap-3 text-sm text-muted-foreground">
              <Shield className="h-4 w-4 text-destructive" />
              You can view Questions Studio, but you do not have edit permission.
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Pick one subtopic
            </CardTitle>
          </CardHeader>

          <CardContent className="grid md:grid-cols-3 gap-2">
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
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Brain className="h-4 w-4 text-primary" />
                Examiner-style generation
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">
              <div className="grid md:grid-cols-4 gap-2">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">Number</p>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">Difficulty</p>
                  <Select value={difficultyMix} onValueChange={setDifficultyMix}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exam-style">Exam-style mix</SelectItem>
                      <SelectItem value="balanced">Balanced</SelectItem>
                      <SelectItem value="easy">Easy only</SelectItem>
                      <SelectItem value="medium">Medium only</SelectItem>
                      <SelectItem value="hard">Hard only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">Question type</p>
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

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">Visuals</p>
                  <Select value={includeVisuals ? "yes" : "no"} onValueChange={(v) => setIncludeVisuals(v === "yes")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Include if useful</SelectItem>
                      <SelectItem value="no">No visuals</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => generateQuestions(true)} disabled={busy || !canEdit} className="gap-1.5">
                  {busy ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Generate questions
                </Button>

                <Button variant="outline" onClick={addManualQuestion} disabled={!canEdit} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Add manual question
                </Button>

                <Button variant="outline" onClick={loadQuestions} className="gap-1.5">
                  <RefreshCcw className="h-4 w-4" />
                  Refresh
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                This uses examiner logic: syllabus point + command word + context + marks + marking points.
              </p>
            </CardContent>
          </Card>
        )}

        {questions.length > 0 && (
          <div className="grid lg:grid-cols-[280px_1fr] gap-4">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="text-base">Questions ({questions.length})</CardTitle>
              </CardHeader>

              <CardContent className="space-y-2 max-h-[650px] overflow-y-auto">
                {questions.map((q, index) => (
                  <button
                    key={q.id}
                    onClick={() => setSelectedQuestionId(q.id)}
                    className={`w-full text-left rounded-xl border p-3 text-xs transition ${
                      selectedQuestion?.id === q.id ? "border-primary bg-primary/10" : "hover:bg-secondary"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        Q{index + 1}. {q.question_title || "Untitled"}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {q.status}
                      </Badge>
                    </div>

                    <p className="mt-1 line-clamp-2 text-muted-foreground">
                      {q.question_text || "No question text yet"}
                    </p>

                    <div className="mt-2 flex gap-1 flex-wrap">
                      <Badge variant="secondary" className="text-[10px]">
                        {q.marks || 1} marks
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {q.difficulty || "medium"}
                      </Badge>
                      {q.command_word && (
                        <Badge variant="secondary" className="text-[10px]">
                          {q.command_word}
                        </Badge>
                      )}
                    </div>
                  </button>
                ))}
              </CardContent>
            </Card>

            {selectedQuestion && (
              <QuestionEditor
                question={selectedQuestion}
                canEdit={canEdit}
                saving={savingId === selectedQuestion.id}
                onSave={(patch) => saveQuestion(selectedQuestion.id, patch)}
                onDelete={() => deleteQuestion(selectedQuestion.id)}
                onStatus={(status) => setStatus(selectedQuestion.id, status)}
                showPreview={showPreview}
                setShowPreview={setShowPreview}
              />
            )}
          </div>
        )}

        {subtopic && questions.length === 0 && (
          <Card>
            <CardContent className="pt-6 text-center space-y-2">
              <HelpCircle className="h-10 w-10 mx-auto text-muted-foreground" />
              <h3 className="font-semibold">No questions yet</h3>
              <p className="text-sm text-muted-foreground">
                Generate examiner-style questions for this subtopic, or add one manually.
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>All Questions</span>

              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-40 h-8">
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
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-1 max-h-96 overflow-y-auto">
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
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-secondary flex items-center justify-between text-xs"
              >
                <span className="truncate">
                  {q.subject} · {q.topic} · <strong>{q.subtopic}</strong> · {q.question_title}
                </span>
                <Badge variant="outline" className="text-[10px] ml-2 shrink-0">
                  {q.status}
                </Badge>
              </button>
            ))}

            {allQuestions.length === 0 && (
              <p className="text-xs text-muted-foreground p-2">No questions match this filter.</p>
            )}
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
  showPreview,
  setShowPreview,
}: {
  question: any;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Record<string, any>) => void;
  onDelete: () => void;
  onStatus: (status: QuestionStatus) => void;
  showPreview: boolean;
  setShowPreview: (v: boolean) => void;
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center justify-between gap-2">
          <span className="truncate">{question.question_title || "Question Editor"}</span>

          <div className="flex items-center gap-1">
            <Badge variant="outline">{question.status}</Badge>

            <Button variant="outline" size="sm" onClick={() => setShowPreview(!showPreview)} className="gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Preview
            </Button>
          </div>
        </CardTitle>
      </CardHeader>

      <CardContent>
        <Tabs defaultValue="question">
          <TabsList className="w-full overflow-x-auto justify-start">
            <TabsTrigger value="question">Question</TabsTrigger>
            <TabsTrigger value="marking">Marking</TabsTrigger>
            <TabsTrigger value="examiner">Examiner Logic</TabsTrigger>
            <TabsTrigger value="visuals">Visuals</TabsTrigger>
            <TabsTrigger value="student">Student Preview</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
          </TabsList>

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

            <div className="grid md:grid-cols-4 gap-2">
              <SelectField
                label="Type"
                value={question.question_type || "short_answer"}
                onChange={(v) => onSave({ question_type: v })}
                disabled={!canEdit}
                options={[
                  "multiple_choice",
                  "short_answer",
                  "structured",
                  "essay",
                  "calculation",
                  "diagram_labeling",
                  "data_response",
                  "practical",
                ]}
              />

              <SelectField
                label="Difficulty"
                value={question.difficulty || "medium"}
                onChange={(v) => onSave({ difficulty: v })}
                disabled={!canEdit}
                options={["easy", "medium", "hard", "challenge"]}
              />

              <NumberField
                label="Marks"
                value={question.marks || 1}
                onSave={(v) => onSave({ marks: v })}
                disabled={!canEdit}
              />

              <NumberField
                label="Time limit"
                value={question.time_limit_minutes || 1}
                onSave={(v) => onSave({ time_limit_minutes: v })}
                disabled={!canEdit}
              />
            </div>

            <FieldText
              label="Hint"
              value={question.hint || ""}
              onSave={(v) => onSave({ hint: v })}
              textarea
              disabled={!canEdit}
            />

            <FieldText
              label="Explanation"
              value={question.explanation || ""}
              onSave={(v) => onSave({ explanation: v })}
              textarea
              disabled={!canEdit}
            />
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
          </TabsContent>

          <TabsContent value="examiner" className="space-y-3 pt-3">
            <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
              <strong>Examiner formula:</strong> syllabus point + command word + context + marks + marking points.
            </div>

            <SelectField
              label="Assessment objective"
              value={question.assessment_objective || ""}
              onChange={(v) => onSave({ assessment_objective: v })}
              disabled={!canEdit}
              options={["AO1 knowledge", "AO2 application", "AO3 analysis/practical"]}
            />

            <SelectField
              label="Command word"
              value={question.command_word || ""}
              onChange={(v) => onSave({ command_word: v })}
              disabled={!canEdit}
              options={["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"]}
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

            <SelectField
              label="Formula required?"
              value={question.formula_required ? "yes" : "no"}
              onChange={(v) => onSave({ formula_required: v === "yes" })}
              disabled={!canEdit}
              options={["no", "yes"]}
            />

            <FieldText
              label="Formula reference"
              value={question.formula_reference || ""}
              onSave={(v) => onSave({ formula_reference: v })}
              disabled={!canEdit}
            />
          </TabsContent>

          <TabsContent value="visuals" className="space-y-3 pt-3">
            <SelectField
              label="Diagram required?"
              value={question.diagram_required ? "yes" : "no"}
              onChange={(v) => onSave({ diagram_required: v === "yes" })}
              disabled={!canEdit}
              options={["no", "yes"]}
            />

            <SelectField
              label="Visual type"
              value={question.visual_type || "none"}
              onChange={(v) => onSave({ visual_type: v })}
              disabled={!canEdit}
              options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram"]}
            />

            <FieldText
              label="Visual prompt"
              value={question.visual_prompt || ""}
              onSave={(v) => onSave({ visual_prompt: v })}
              textarea
              disabled={!canEdit}
            />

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

            <SvgEditor
              value={question.visual_svg || ""}
              onSave={(v) => onSave({ visual_svg: v })}
              disabled={!canEdit}
            />
          </TabsContent>

          <TabsContent value="student" className="pt-3">
            <QuestionPreview question={question} />
          </TabsContent>

          <TabsContent value="json" className="pt-3">
            <pre className="bg-card border border-border rounded-xl p-3 text-[11px] overflow-x-auto max-h-[600px]">
              {JSON.stringify(question, null, 2)}
            </pre>
          </TabsContent>
        </Tabs>

        <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
          {question.status !== "approved" && question.status !== "published" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onStatus("approved")}
              disabled={!canEdit || saving}
              className="gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve
            </Button>
          )}

          {question.status !== "published" && (
            <Button size="sm" onClick={() => onStatus("published")} disabled={!canEdit || saving}>
              Publish
            </Button>
          )}

          <Button size="sm" variant="outline" onClick={() => onStatus("draft")} disabled={!canEdit || saving}>
            Move to draft
          </Button>

          <Button
            size="sm"
            variant="destructive"
            onClick={onDelete}
            disabled={!canEdit || saving}
            className="ml-auto gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

const QuestionPreview = ({ question }: { question: any }) => (
  <div className="space-y-4">
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Badge>{question.marks || 1} marks</Badge>
        <Badge variant="secondary">{question.difficulty || "medium"}</Badge>
        {question.command_word && <Badge variant="outline">{question.command_word}</Badge>}
        {question.assessment_objective && <Badge variant="outline">{question.assessment_objective}</Badge>}
      </div>

      <h3 className="font-bold text-lg mb-2">{question.question_title || "Question"}</h3>

      <p className="whitespace-pre-wrap leading-relaxed">{question.question_text || "No question text yet."}</p>

      {question.visual_svg && (
        <div className="mt-4 rounded-xl border bg-white p-3 overflow-auto">
          <div className="max-w-full" dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img
          src={question.visual_image_url}
          alt={question.visual_prompt || "Question visual"}
          className="mt-4 rounded-xl border max-h-[420px] w-full object-contain bg-white"
        />
      )}
    </div>

    <div className="rounded-2xl border bg-green-50/60 dark:bg-green-950/20 p-4">
      <h4 className="font-bold mb-2">Model answer</h4>
      <p className="whitespace-pre-wrap text-sm">{question.model_answer || "No model answer yet."}</p>
    </div>

    <div className="rounded-2xl border bg-blue-50/60 dark:bg-blue-950/20 p-4">
      <h4 className="font-bold mb-2">Marking points</h4>
      <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(question.marking_points || [], null, 2)}</pre>
    </div>

    <div className="rounded-2xl border bg-yellow-50/60 dark:bg-yellow-950/20 p-4">
      <h4 className="font-bold mb-2">Don’t lose marks here</h4>
      <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(question.common_mistakes || [], null, 2)}</pre>
    </div>
  </div>
);

const FieldText = ({
  value,
  onSave,
  label,
  textarea,
  disabled,
}: {
  value: string;
  onSave: (v: string) => void;
  label?: string;
  textarea?: boolean;
  disabled?: boolean;
}) => {
  const [v, setV] = useState(value);

  useEffect(() => {
    setV(value);
  }, [value]);

  return (
    <div className="space-y-2">
      {label && <p className="text-xs font-semibold text-muted-foreground">{label}</p>}

      {textarea ? (
        <Textarea value={v} onChange={(e) => setV(e.target.value)} className="min-h-[100px]" disabled={disabled} />
      ) : (
        <Input value={v} onChange={(e) => setV(e.target.value)} disabled={disabled} />
      )}

      <Button size="sm" onClick={() => onSave(v)} className="h-7 gap-1.5 text-[11px]" disabled={disabled}>
        <Save className="h-3.5 w-3.5" />
        Save
      </Button>
    </div>
  );
};

const NumberField = ({
  value,
  onSave,
  label,
  disabled,
}: {
  value: number;
  onSave: (v: number) => void;
  label: string;
  disabled?: boolean;
}) => {
  const [v, setV] = useState<number>(value);

  useEffect(() => {
    setV(value);
  }, [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <Input type="number" value={v} onChange={(e) => setV(Number(e.target.value))} disabled={disabled} />
      <Button size="sm" onClick={() => onSave(v)} className="h-7 gap-1.5 text-[11px]" disabled={disabled}>
        <Save className="h-3.5 w-3.5" />
        Save
      </Button>
    </div>
  );
};

const SelectField = ({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) => (
  <div className="space-y-2">
    <p className="text-xs font-semibold text-muted-foreground">{label}</p>
    <Select value={value || options[0]} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt} value={opt}>
            {opt}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

const JsonField = ({
  value,
  onSave,
  label,
  disabled,
}: {
  value: any;
  onSave: (v: any) => void;
  label: string;
  disabled?: boolean;
}) => {
  const [text, setText] = useState(() => JSON.stringify(value ?? [], null, 2));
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
        className="font-mono text-[11px] min-h-[140px]"
        disabled={disabled}
      />

      {err && <p className="text-[11px] text-destructive">{err}</p>}

      <Button
        size="sm"
        className="h-7 gap-1.5 text-[11px]"
        disabled={disabled}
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
        Save
      </Button>
    </div>
  );
};

const SvgEditor = ({ value, onSave, disabled }: { value: string; onSave: (v: string) => void; disabled?: boolean }) => {
  const [v, setV] = useState(value);

  useEffect(() => {
    setV(value);
  }, [value]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">SVG code</p>

      <Textarea
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="<svg viewBox='0 0 800 500'>...</svg>"
        className="font-mono text-[11px] min-h-[180px]"
        disabled={disabled}
      />

      <div className="flex gap-2 items-start">
        <Button size="sm" onClick={() => onSave(v)} className="h-7 gap-1.5 text-[11px]" disabled={disabled}>
          <Save className="h-3.5 w-3.5" />
          Save SVG
        </Button>

        {v && (
          <div className="ml-auto max-w-[220px] rounded-lg border bg-white p-2 overflow-hidden">
            <div dangerouslySetInnerHTML={{ __html: v }} />
          </div>
        )}
      </div>
    </div>
  );
};

export default QuestionsStudio;
