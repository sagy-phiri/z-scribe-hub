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
  Target,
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

  const generateQuestions = async () => {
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
        force: true,
      },
    });

    setBusy(false);

    if (error || data?.error) {
      toast.error(data?.error || error?.message || "Generation failed");
      return;
    }

    if (data?.questions?.length) {
      setQuestions(data.questions);
      setSelectedQuestionId(data.questions[0]?.id || "");
      toast.success(`Generated ${data.questions.length} questions`);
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

    const row = {
      subject: subjectName,
      topic: topicName,
      subtopic,
      question_title: `${subtopic} Question`,
      question_text: "",
      student_instructions: "Answer the question in the space provided.",
      question_type: "short_answer",
      difficulty: "medium",
      marks: 2,
      time_limit_minutes: 2,
      assessment_objective: "AO1 knowledge",
      command_word: "state",
      syllabus_skill: "",
      context: "",
      answer_space_type: "lines",
      answer_space_lines: 4,
      answer_space_placeholder: "Write your answer here...",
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
                Create, edit, mark, approve, and publish exam-style questions.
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
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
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
                        Q{index + 1}: {q.question_title || "Untitled"} · {q.marks || 1} marks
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
                        Q{index + 1}. {q.question_title || "Untitled"}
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
        <Tabs defaultValue="question">
          <TabsList className="w-full grid grid-cols-2 sm:grid-cols-4 h-auto">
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
                value={question.answer_space_type || "lines"}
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
              value={question.answer_space_placeholder || "Write your answer here..."}
              onSave={(v) => onSave({ answer_space_placeholder: v })}
              disabled={!canEdit}
            />

            <StudentQuestionPreview question={question} />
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

        <StudentQuestionPreview question={question} />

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

const StudentQuestionPreview = ({ question }: { question: any }) => (
  <Card className="bg-muted/30">
    <CardHeader className="pb-2">
      <CardTitle className="text-sm flex items-center gap-2">
        <Eye className="h-4 w-4" />
        Student preview
      </CardTitle>
    </CardHeader>

    <CardContent className="space-y-3">
      <div className="flex flex-wrap gap-1">
        <Badge>{question.marks || 1} marks</Badge>
        {question.command_word && <Badge variant="outline">{question.command_word}</Badge>}
      </div>

      {question.student_instructions && (
        <p className="text-xs text-muted-foreground">{question.student_instructions}</p>
      )}

      <p className="whitespace-pre-wrap text-sm leading-relaxed">{question.question_text || "No question text yet."}</p>

      {question.visual_svg && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img
          src={question.visual_image_url}
          alt="Question visual"
          className="rounded-xl border bg-white w-full object-contain"
        />
      )}

      <AnswerSpacePreview question={question} />
    </CardContent>
  </Card>
);

const AnswerSpacePreview = ({ question }: { question: any }) => {
  const lines = Math.max(Number(question.answer_space_lines || 4), 1);
  const type = question.answer_space_type || "lines";

  if (type === "short_text") {
    return <Input disabled placeholder={question.answer_space_placeholder || "Write your answer here..."} />;
  }

  if (type === "paragraph") {
    return (
      <Textarea
        disabled
        className="min-h-[120px]"
        placeholder={question.answer_space_placeholder || "Write your answer here..."}
      />
    );
  }

  if (type === "working_space") {
    return (
      <div className="rounded-xl border bg-white p-3 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">Working space</p>
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="border-b border-dashed h-6" />
        ))}
      </div>
    );
  }

  if (type === "diagram") {
    return (
      <div className="rounded-xl border border-dashed bg-white p-6 text-center text-sm text-muted-foreground">
        Draw your diagram here.
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-3 space-y-3">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="border-b h-6" />
      ))}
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
  Target,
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

  const generateQuestions = async () => {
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
        force: true,
      },
    });

    setBusy(false);

    if (error || data?.error) {
      toast.error(data?.error || error?.message || "Generation failed");
      return;
    }

    if (data?.questions?.length) {
      setQuestions(data.questions);
      setSelectedQuestionId(data.questions[0]?.id || "");
      toast.success(`Generated ${data.questions.length} questions`);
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

    const row = {
      subject: subjectName,
      topic: topicName,
      subtopic,
      question_title: `${subtopic} Question`,
      question_text: "",
      student_instructions: "Answer the question in the space provided.",
      question_type: "short_answer",
      difficulty: "medium",
      marks: 2,
      time_limit_minutes: 2,
      assessment_objective: "AO1 knowledge",
      command_word: "state",
      syllabus_skill: "",
      context: "",
      answer_space_type: "lines",
      answer_space_lines: 4,
      answer_space_placeholder: "Write your answer here...",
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
                Create, edit, mark, approve, and publish exam-style questions.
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
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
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
                        Q{index + 1}: {q.question_title || "Untitled"} · {q.marks || 1} marks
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
                        Q{index + 1}. {q.question_title || "Untitled"}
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
        <Tabs defaultValue="question">
          <TabsList className="w-full grid grid-cols-2 sm:grid-cols-4 h-auto">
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
                value={question.answer_space_type || "lines"}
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
              value={question.answer_space_placeholder || "Write your answer here..."}
              onSave={(v) => onSave({ answer_space_placeholder: v })}
              disabled={!canEdit}
            />

            <StudentQuestionPreview question={question} />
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

        <StudentQuestionPreview question={question} />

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

const StudentQuestionPreview = ({ question }: { question: any }) => (
  <Card className="bg-muted/30">
    <CardHeader className="pb-2">
      <CardTitle className="text-sm flex items-center gap-2">
        <Eye className="h-4 w-4" />
        Student preview
      </CardTitle>
    </CardHeader>

    <CardContent className="space-y-3">
      <div className="flex flex-wrap gap-1">
        <Badge>{question.marks || 1} marks</Badge>
        {question.command_word && <Badge variant="outline">{question.command_word}</Badge>}
      </div>

      {question.student_instructions && (
        <p className="text-xs text-muted-foreground">{question.student_instructions}</p>
      )}

      <p className="whitespace-pre-wrap text-sm leading-relaxed">{question.question_text || "No question text yet."}</p>

      {question.visual_svg && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img
          src={question.visual_image_url}
          alt="Question visual"
          className="rounded-xl border bg-white w-full object-contain"
        />
      )}

      <AnswerSpacePreview question={question} />
    </CardContent>
  </Card>
);

const AnswerSpacePreview = ({ question }: { question: any }) => {
  const lines = Math.max(Number(question.answer_space_lines || 4), 1);
  const type = question.answer_space_type || "lines";

  if (type === "short_text") {
    return <Input disabled placeholder={question.answer_space_placeholder || "Write your answer here..."} />;
  }

  if (type === "paragraph") {
    return (
      <Textarea
        disabled
        className="min-h-[120px]"
        placeholder={question.answer_space_placeholder || "Write your answer here..."}
      />
    );
  }

  if (type === "working_space") {
    return (
      <div className="rounded-xl border bg-white p-3 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">Working space</p>
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="border-b border-dashed h-6" />
        ))}
      </div>
    );
  }

  if (type === "diagram") {
    return (
      <div className="rounded-xl border border-dashed bg-white p-6 text-center text-sm text-muted-foreground">
        Draw your diagram here.
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-3 space-y-3">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="border-b h-6" />
      ))}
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
