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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  const selectedQuestion =
    questions.find((q) => q.id === selectedQuestionId) || questions[0] || null;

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
      .select(
        "id,subject,topic,subtopic,question_title,difficulty,marks,status,updated_at"
      )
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

    const { data, error } = await supabase
      .from("zscribe_questions")
      .insert(row)
      .select()
      .single();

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

    const { error } = await supabase
      .from("zscribe_questions")
      .delete()
      .eq("id", selectedQuestion.id);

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
                        selectedQuestion?.id === q.id
                          ? "border-primary bg-primary/10"
                          : "hover:bg-secondary"
                      }`}
                    >
                      <div className="font-semibold truncate">
                        Q{index + 1}. {q.question_title || "Untitled"}
                      </div>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">
                        {q.question_text || "No text yet"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">{q.marks} marks</Badge>
                        <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
              <p className="text-sm text-muted-foreground">
                Generate questions or add one manually.
              </p>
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
                    const subjEntry = Object.entries(SUBJECTS_DATA).find(
                      ([_, s]) => s.name === q.subject
                    );
                    if (!subjEntry) return;

                    const topicEntry = subjEntry[1].topics.find(
                      (t) => t.name === q.topic
                    );
                    if (!topicEntry) return;

                    setSubjectKey(subjEntry[0]);
                    setTopicId(topicEntry.id);
                    setSubtopic(q.subtopic);
                    setSelectedQuestionId(q.id);
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{q.subject} · {q.subtopic}</span>
                    <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
            <TabsTrigger value="question" className="text-xs">Question</TabsTrigger>
            <TabsTrigger value="answer" className="text-xs">Answer Space</TabsTrigger>
            <TabsTrigger value="marking" className="text-xs">Marking</TabsTrigger>
            <TabsTrigger value="visual" className="text-xs">Visual</TabsTrigger>
          </TabsList>

          <TabsContent value="question" className="space-y-3 pt-3">
            <FieldText label="Question title" value={question.question_title || ""} onSave={(v) => onSave({ question_title: v })} disabled={!canEdit} />
            <FieldText label="Question text" value={question.question_text || ""} onSave={(v) => onSave({ question_text: v })} textarea disabled={!canEdit} />
            <FieldText label="Student instructions" value={question.student_instructions || "Answer the question in the space provided."} onSave={(v) => onSave({ student_instructions: v })} textarea disabled={!canEdit} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              <SmallSelect label="Type" value={question.question_type || "short_answer"} options={["short_answer", "structured", "calculation", "diagram_labeling", "data_response", "practical", "essay", "multiple_choice"]} onChange={(v) => onSave({ question_type: v })} disabled={!canEdit} />
              <SmallSelect label="Difficulty" value={question.difficulty || "medium"} options={["easy", "medium", "hard", "challenge"]} onChange={(v) => onSave({ difficulty: v })} disabled={!canEdit} />
              <NumberField label="Marks" value={question.marks || 1} onSave={(v) => onSave({ marks: v })} disabled={!canEdit} />
              <NumberField label="Minutes" value={question.time_limit_minutes || 1} onSave={(v) => onSave({ time_limit_minutes: v })} disabled={!canEdit} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <SmallSelect label="Command word" value={question.command_word || "state"} options={["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"]} onChange={(v) => onSave({ command_word: v })} disabled={!canEdit} />
              <SmallSelect label="Assessment objective" value={question.assessment_objective || "AO1 knowledge"} options={["AO1 knowledge", "AO2 application", "AO3 analysis/practical"]} onChange={(v) => onSave({ assessment_objective: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Syllabus skill" value={question.syllabus_skill || ""} onSave={(v) => onSave({ syllabus_skill: v })} textarea disabled={!canEdit} />
            <FieldText label="Context" value={question.context || ""} onSave={(v) => onSave({ context: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="answer" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Answer space type" value={question.answer_space_type || "lines"} options={["short_text", "paragraph", "lines", "working_space", "table", "diagram"]} onChange={(v) => onSave({ answer_space_type: v })} disabled={!canEdit} />
              <NumberField label="Answer lines" value={question.answer_space_lines || 4} onSave={(v) => onSave({ answer_space_lines: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Placeholder" value={question.answer_space_placeholder || "Write your answer here..."} onSave={(v) => onSave({ answer_space_placeholder: v })} disabled={!canEdit} />

            <StudentQuestionPreview question={question} />
          </TabsContent>

          <TabsContent value="marking" className="space-y-3 pt-3">
            <FieldText label="Model answer" value={question.model_answer || ""} onSave={(v) => onSave({ model_answer: v })} textarea disabled={!canEdit} />
            <JsonField label="Marking points" value={question.marking_points || []} onSave={(v) => onSave({ marking_points: v })} disabled={!canEdit} />
            <JsonField label="Accepted keywords" value={question.accepted_keywords || []} onSave={(v) => onSave({ accepted_keywords: v })} disabled={!canEdit} />
            <JsonField label="Rejected phrases" value={question.rejected_phrases || []} onSave={(v) => onSave({ rejected_phrases: v })} disabled={!canEdit} />
            <JsonField label="Common mistakes" value={question.common_mistakes || []} onSave={(v) => onSave({ common_mistakes: v })} disabled={!canEdit} />
            <JsonField label="Say this, not that" value={question.say_this_not_that || []} onSave={(v) => onSave({ say_this_not_that: v })} disabled={!canEdit} />
            <JsonField label="Answer checking rules" value={question.answer_checking_rules || []} onSave={(v) => onSave({ answer_checking_rules: v })} disabled={!canEdit} />
            <FieldText label="Explanation after marking" value={question.explanation || ""} onSave={(v) => onSave({ explanation: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="visual" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Diagram required?" value={question.diagram_required ? "yes" : "no"} options={["no", "yes"]} onChange={(v) => onSave({ diagram_required: v === "yes" })} disabled={!canEdit} />
              <SmallSelect label="Visual type" value={question.visual_type || "none"} options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram"]} onChange={(v) => onSave({ visual_type: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Visual prompt" value={question.visual_prompt || ""} onSave={(v) => onSave({ visual_prompt: v })} textarea disabled={!canEdit} />
            <FieldText label="Visual image URL" value={question.visual_image_url || ""} onSave={(v) => onSave({ visual_image_url: v })} disabled={!canEdit} />
            <JsonField label="Visual labels" value={question.visual_labels || []} onSave={(v) => onSave({ visual_labels: v })} disabled={!canEdit} />
            <SvgField value={question.visual_svg || ""} onSave={(v) => onSave({ visual_svg: v })} disabled={!canEdit} />
          </TabsContent>
        </Tabs>

        <StudentQuestionPreview question={question} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t pt-3">
          <Button variant="outline" onClick={() => onStatus("approved")} disabled={!canEdit || saving} className="gap-1.5">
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

      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {question.question_text || "No question text yet."}
      </p>

      {question.visual_svg && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img src={question.visual_image_url} alt="Question visual" className="rounded-xl border bg-white w-full object-contain" />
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
    return <Textarea disabled className="min-h-[120px]" placeholder={question.answer_space_placeholder || "Write your answer here..."} />;
  }

  if (type === "working_space") {
    return (
      <div className="rounded-xl border bg-white p-3 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">Working space</p>
        {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b border-dashed h-6" />)}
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
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b h-6" />)}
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
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-[11px] min-h-[130px]" disabled={disabled} />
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
      <Textarea value={v} onChange={(e) => setV(e.target.value)} className="font-mono text-[11px] min-h-[160px]" disabled={disabled} placeholder="<svg viewBox='0 0 800 500'>...</svg>" />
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

export default QuestionsStudio;import { useEffect, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  const selectedQuestion =
    questions.find((q) => q.id === selectedQuestionId) || questions[0] || null;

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
      .select(
        "id,subject,topic,subtopic,question_title,difficulty,marks,status,updated_at"
      )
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

    const { data, error } = await supabase
      .from("zscribe_questions")
      .insert(row)
      .select()
      .single();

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

    const { error } = await supabase
      .from("zscribe_questions")
      .delete()
      .eq("id", selectedQuestion.id);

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
                        selectedQuestion?.id === q.id
                          ? "border-primary bg-primary/10"
                          : "hover:bg-secondary"
                      }`}
                    >
                      <div className="font-semibold truncate">
                        Q{index + 1}. {q.question_title || "Untitled"}
                      </div>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">
                        {q.question_text || "No text yet"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">{q.marks} marks</Badge>
                        <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
              <p className="text-sm text-muted-foreground">
                Generate questions or add one manually.
              </p>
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
                    const subjEntry = Object.entries(SUBJECTS_DATA).find(
                      ([_, s]) => s.name === q.subject
                    );
                    if (!subjEntry) return;

                    const topicEntry = subjEntry[1].topics.find(
                      (t) => t.name === q.topic
                    );
                    if (!topicEntry) return;

                    setSubjectKey(subjEntry[0]);
                    setTopicId(topicEntry.id);
                    setSubtopic(q.subtopic);
                    setSelectedQuestionId(q.id);
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{q.subject} · {q.subtopic}</span>
                    <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
            <TabsTrigger value="question" className="text-xs">Question</TabsTrigger>
            <TabsTrigger value="answer" className="text-xs">Answer Space</TabsTrigger>
            <TabsTrigger value="marking" className="text-xs">Marking</TabsTrigger>
            <TabsTrigger value="visual" className="text-xs">Visual</TabsTrigger>
          </TabsList>

          <TabsContent value="question" className="space-y-3 pt-3">
            <FieldText label="Question title" value={question.question_title || ""} onSave={(v) => onSave({ question_title: v })} disabled={!canEdit} />
            <FieldText label="Question text" value={question.question_text || ""} onSave={(v) => onSave({ question_text: v })} textarea disabled={!canEdit} />
            <FieldText label="Student instructions" value={question.student_instructions || "Answer the question in the space provided."} onSave={(v) => onSave({ student_instructions: v })} textarea disabled={!canEdit} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              <SmallSelect label="Type" value={question.question_type || "short_answer"} options={["short_answer", "structured", "calculation", "diagram_labeling", "data_response", "practical", "essay", "multiple_choice"]} onChange={(v) => onSave({ question_type: v })} disabled={!canEdit} />
              <SmallSelect label="Difficulty" value={question.difficulty || "medium"} options={["easy", "medium", "hard", "challenge"]} onChange={(v) => onSave({ difficulty: v })} disabled={!canEdit} />
              <NumberField label="Marks" value={question.marks || 1} onSave={(v) => onSave({ marks: v })} disabled={!canEdit} />
              <NumberField label="Minutes" value={question.time_limit_minutes || 1} onSave={(v) => onSave({ time_limit_minutes: v })} disabled={!canEdit} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <SmallSelect label="Command word" value={question.command_word || "state"} options={["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"]} onChange={(v) => onSave({ command_word: v })} disabled={!canEdit} />
              <SmallSelect label="Assessment objective" value={question.assessment_objective || "AO1 knowledge"} options={["AO1 knowledge", "AO2 application", "AO3 analysis/practical"]} onChange={(v) => onSave({ assessment_objective: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Syllabus skill" value={question.syllabus_skill || ""} onSave={(v) => onSave({ syllabus_skill: v })} textarea disabled={!canEdit} />
            <FieldText label="Context" value={question.context || ""} onSave={(v) => onSave({ context: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="answer" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Answer space type" value={question.answer_space_type || "lines"} options={["short_text", "paragraph", "lines", "working_space", "table", "diagram"]} onChange={(v) => onSave({ answer_space_type: v })} disabled={!canEdit} />
              <NumberField label="Answer lines" value={question.answer_space_lines || 4} onSave={(v) => onSave({ answer_space_lines: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Placeholder" value={question.answer_space_placeholder || "Write your answer here..."} onSave={(v) => onSave({ answer_space_placeholder: v })} disabled={!canEdit} />

            <StudentQuestionPreview question={question} />
          </TabsContent>

          <TabsContent value="marking" className="space-y-3 pt-3">
            <FieldText label="Model answer" value={question.model_answer || ""} onSave={(v) => onSave({ model_answer: v })} textarea disabled={!canEdit} />
            <JsonField label="Marking points" value={question.marking_points || []} onSave={(v) => onSave({ marking_points: v })} disabled={!canEdit} />
            <JsonField label="Accepted keywords" value={question.accepted_keywords || []} onSave={(v) => onSave({ accepted_keywords: v })} disabled={!canEdit} />
            <JsonField label="Rejected phrases" value={question.rejected_phrases || []} onSave={(v) => onSave({ rejected_phrases: v })} disabled={!canEdit} />
            <JsonField label="Common mistakes" value={question.common_mistakes || []} onSave={(v) => onSave({ common_mistakes: v })} disabled={!canEdit} />
            <JsonField label="Say this, not that" value={question.say_this_not_that || []} onSave={(v) => onSave({ say_this_not_that: v })} disabled={!canEdit} />
            <JsonField label="Answer checking rules" value={question.answer_checking_rules || []} onSave={(v) => onSave({ answer_checking_rules: v })} disabled={!canEdit} />
            <FieldText label="Explanation after marking" value={question.explanation || ""} onSave={(v) => onSave({ explanation: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="visual" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Diagram required?" value={question.diagram_required ? "yes" : "no"} options={["no", "yes"]} onChange={(v) => onSave({ diagram_required: v === "yes" })} disabled={!canEdit} />
              <SmallSelect label="Visual type" value={question.visual_type || "none"} options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram"]} onChange={(v) => onSave({ visual_type: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Visual prompt" value={question.visual_prompt || ""} onSave={(v) => onSave({ visual_prompt: v })} textarea disabled={!canEdit} />
            <FieldText label="Visual image URL" value={question.visual_image_url || ""} onSave={(v) => onSave({ visual_image_url: v })} disabled={!canEdit} />
            <JsonField label="Visual labels" value={question.visual_labels || []} onSave={(v) => onSave({ visual_labels: v })} disabled={!canEdit} />
            <SvgField value={question.visual_svg || ""} onSave={(v) => onSave({ visual_svg: v })} disabled={!canEdit} />
          </TabsContent>
        </Tabs>

        <StudentQuestionPreview question={question} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t pt-3">
          <Button variant="outline" onClick={() => onStatus("approved")} disabled={!canEdit || saving} className="gap-1.5">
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

      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {question.question_text || "No question text yet."}
      </p>

      {question.visual_svg && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img src={question.visual_image_url} alt="Question visual" className="rounded-xl border bg-white w-full object-contain" />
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
    return <Textarea disabled className="min-h-[120px]" placeholder={question.answer_space_placeholder || "Write your answer here..."} />;
  }

  if (type === "working_space") {
    return (
      <div className="rounded-xl border bg-white p-3 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">Working space</p>
        {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b border-dashed h-6" />)}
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
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b h-6" />)}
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
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-[11px] min-h-[130px]" disabled={disabled} />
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
      <Textarea value={v} onChange={(e) => setV(e.target.value)} className="font-mono text-[11px] min-h-[160px]" disabled={disabled} placeholder="<svg viewBox='0 0 800 500'>...</svg>" />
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

export default QuestionsStudio;import { useEffect, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  const selectedQuestion =
    questions.find((q) => q.id === selectedQuestionId) || questions[0] || null;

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
      .select(
        "id,subject,topic,subtopic,question_title,difficulty,marks,status,updated_at"
      )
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

    const { data, error } = await supabase
      .from("zscribe_questions")
      .insert(row)
      .select()
      .single();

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

    const { error } = await supabase
      .from("zscribe_questions")
      .delete()
      .eq("id", selectedQuestion.id);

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
                        selectedQuestion?.id === q.id
                          ? "border-primary bg-primary/10"
                          : "hover:bg-secondary"
                      }`}
                    >
                      <div className="font-semibold truncate">
                        Q{index + 1}. {q.question_title || "Untitled"}
                      </div>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">
                        {q.question_text || "No text yet"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">{q.marks} marks</Badge>
                        <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
              <p className="text-sm text-muted-foreground">
                Generate questions or add one manually.
              </p>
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
                    const subjEntry = Object.entries(SUBJECTS_DATA).find(
                      ([_, s]) => s.name === q.subject
                    );
                    if (!subjEntry) return;

                    const topicEntry = subjEntry[1].topics.find(
                      (t) => t.name === q.topic
                    );
                    if (!topicEntry) return;

                    setSubjectKey(subjEntry[0]);
                    setTopicId(topicEntry.id);
                    setSubtopic(q.subtopic);
                    setSelectedQuestionId(q.id);
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{q.subject} · {q.subtopic}</span>
                    <Badge variant="outline" className="text-[10px]">{q.status}</Badge>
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
            <TabsTrigger value="question" className="text-xs">Question</TabsTrigger>
            <TabsTrigger value="answer" className="text-xs">Answer Space</TabsTrigger>
            <TabsTrigger value="marking" className="text-xs">Marking</TabsTrigger>
            <TabsTrigger value="visual" className="text-xs">Visual</TabsTrigger>
          </TabsList>

          <TabsContent value="question" className="space-y-3 pt-3">
            <FieldText label="Question title" value={question.question_title || ""} onSave={(v) => onSave({ question_title: v })} disabled={!canEdit} />
            <FieldText label="Question text" value={question.question_text || ""} onSave={(v) => onSave({ question_text: v })} textarea disabled={!canEdit} />
            <FieldText label="Student instructions" value={question.student_instructions || "Answer the question in the space provided."} onSave={(v) => onSave({ student_instructions: v })} textarea disabled={!canEdit} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              <SmallSelect label="Type" value={question.question_type || "short_answer"} options={["short_answer", "structured", "calculation", "diagram_labeling", "data_response", "practical", "essay", "multiple_choice"]} onChange={(v) => onSave({ question_type: v })} disabled={!canEdit} />
              <SmallSelect label="Difficulty" value={question.difficulty || "medium"} options={["easy", "medium", "hard", "challenge"]} onChange={(v) => onSave({ difficulty: v })} disabled={!canEdit} />
              <NumberField label="Marks" value={question.marks || 1} onSave={(v) => onSave({ marks: v })} disabled={!canEdit} />
              <NumberField label="Minutes" value={question.time_limit_minutes || 1} onSave={(v) => onSave({ time_limit_minutes: v })} disabled={!canEdit} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <SmallSelect label="Command word" value={question.command_word || "state"} options={["state", "define", "describe", "explain", "compare", "suggest", "calculate", "evaluate"]} onChange={(v) => onSave({ command_word: v })} disabled={!canEdit} />
              <SmallSelect label="Assessment objective" value={question.assessment_objective || "AO1 knowledge"} options={["AO1 knowledge", "AO2 application", "AO3 analysis/practical"]} onChange={(v) => onSave({ assessment_objective: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Syllabus skill" value={question.syllabus_skill || ""} onSave={(v) => onSave({ syllabus_skill: v })} textarea disabled={!canEdit} />
            <FieldText label="Context" value={question.context || ""} onSave={(v) => onSave({ context: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="answer" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Answer space type" value={question.answer_space_type || "lines"} options={["short_text", "paragraph", "lines", "working_space", "table", "diagram"]} onChange={(v) => onSave({ answer_space_type: v })} disabled={!canEdit} />
              <NumberField label="Answer lines" value={question.answer_space_lines || 4} onSave={(v) => onSave({ answer_space_lines: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Placeholder" value={question.answer_space_placeholder || "Write your answer here..."} onSave={(v) => onSave({ answer_space_placeholder: v })} disabled={!canEdit} />

            <StudentQuestionPreview question={question} />
          </TabsContent>

          <TabsContent value="marking" className="space-y-3 pt-3">
            <FieldText label="Model answer" value={question.model_answer || ""} onSave={(v) => onSave({ model_answer: v })} textarea disabled={!canEdit} />
            <JsonField label="Marking points" value={question.marking_points || []} onSave={(v) => onSave({ marking_points: v })} disabled={!canEdit} />
            <JsonField label="Accepted keywords" value={question.accepted_keywords || []} onSave={(v) => onSave({ accepted_keywords: v })} disabled={!canEdit} />
            <JsonField label="Rejected phrases" value={question.rejected_phrases || []} onSave={(v) => onSave({ rejected_phrases: v })} disabled={!canEdit} />
            <JsonField label="Common mistakes" value={question.common_mistakes || []} onSave={(v) => onSave({ common_mistakes: v })} disabled={!canEdit} />
            <JsonField label="Say this, not that" value={question.say_this_not_that || []} onSave={(v) => onSave({ say_this_not_that: v })} disabled={!canEdit} />
            <JsonField label="Answer checking rules" value={question.answer_checking_rules || []} onSave={(v) => onSave({ answer_checking_rules: v })} disabled={!canEdit} />
            <FieldText label="Explanation after marking" value={question.explanation || ""} onSave={(v) => onSave({ explanation: v })} textarea disabled={!canEdit} />
          </TabsContent>

          <TabsContent value="visual" className="space-y-3 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SmallSelect label="Diagram required?" value={question.diagram_required ? "yes" : "no"} options={["no", "yes"]} onChange={(v) => onSave({ diagram_required: v === "yes" })} disabled={!canEdit} />
              <SmallSelect label="Visual type" value={question.visual_type || "none"} options={["none", "svg_diagram", "graph", "table", "flowchart", "labelled_diagram"]} onChange={(v) => onSave({ visual_type: v })} disabled={!canEdit} />
            </div>

            <FieldText label="Visual prompt" value={question.visual_prompt || ""} onSave={(v) => onSave({ visual_prompt: v })} textarea disabled={!canEdit} />
            <FieldText label="Visual image URL" value={question.visual_image_url || ""} onSave={(v) => onSave({ visual_image_url: v })} disabled={!canEdit} />
            <JsonField label="Visual labels" value={question.visual_labels || []} onSave={(v) => onSave({ visual_labels: v })} disabled={!canEdit} />
            <SvgField value={question.visual_svg || ""} onSave={(v) => onSave({ visual_svg: v })} disabled={!canEdit} />
          </TabsContent>
        </Tabs>

        <StudentQuestionPreview question={question} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t pt-3">
          <Button variant="outline" onClick={() => onStatus("approved")} disabled={!canEdit || saving} className="gap-1.5">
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

      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {question.question_text || "No question text yet."}
      </p>

      {question.visual_svg && (
        <div className="rounded-xl border bg-white p-2 overflow-auto">
          <div dangerouslySetInnerHTML={{ __html: question.visual_svg }} />
        </div>
      )}

      {!question.visual_svg && question.visual_image_url && (
        <img src={question.visual_image_url} alt="Question visual" className="rounded-xl border bg-white w-full object-contain" />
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
    return <Textarea disabled className="min-h-[120px]" placeholder={question.answer_space_placeholder || "Write your answer here..."} />;
  }

  if (type === "working_space") {
    return (
      <div className="rounded-xl border bg-white p-3 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">Working space</p>
        {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b border-dashed h-6" />)}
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
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="border-b h-6" />)}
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
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-[11px] min-h-[130px]" disabled={disabled} />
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
      <Textarea value={v} onChange={(e) => setV(e.target.value)} className="font-mono text-[11px] min-h-[160px]" disabled={disabled} placeholder="<svg viewBox='0 0 800 500'>...</svg>" />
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

export default QuestionsStudio;      "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
      "answer_space_lines": 4,
      "answer_space_placeholder": "Write your answer here...",

      "model_answer": "clear model answer used for marking",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why this scores" }
      ],
      "accepted_keywords": ["keywords or phrases that should earn marks"],
      "rejected_phrases": ["wrong/weak phrases that should not earn marks"],
      "common_mistakes": ["mistakes students commonly make"],
      "say_this_not_that": [
        {
          "dont_write": "weak answer",
          "write_this": "better exam wording",
          "why_it_scores": "reason it earns marks"
        }
      ],
      "answer_checking_rules": [
        {
          "rule": "what the marker should check",
          "marks": 1,
          "required": true
        }
      ],

      "exam_skill_tested": "what exam skill this question tests",
      "explanation": "explanation used after marking to teach the student",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "describe the visual needed if any",
        "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
        "svg_code": "",
        "labels": []
      }
    }
  ]
}`;

function buildMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.
Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim these are official ECoL questions.

Use examiner logic:
syllabus point + command word + context + marks + marking points = exam-style question.

Every question must be useful for:
1. student practice,
2. automated answer checking,
3. admin editing,
4. marking feedback.

Reply with VALID JSON ONLY.
No markdown fences.
No explanation outside JSON.`;

  const user = `Create ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals where useful: ${args.includeVisuals ? "yes" : "no"}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

Rules:
- Fill EVERY field.
- Do not leave empty important fields.
- Do not generate hints.
- This is a Questions Studio, so every question must include an answer space.
- The answer space must match the question type:
  - short recall: short_text or lines
  - explanation: paragraph or lines
  - calculation: working_space
  - diagram labelling: diagram
  - data/table questions: table or lines
- The marking_points, model_answer, accepted_keywords, rejected_phrases, common_mistakes, answer_checking_rules, and explanation are very important because they will be used later to check students' answers.
- Every question must have a command word.
- Every question must have an assessment objective.
- Marks must match the depth of the answer.
- Use unfamiliar contexts where useful.
- Include formulas only when needed.
- For questions that need a diagram, graph, table, flowchart, or labelled image, set diagram_required=true.
- If include visuals is yes and a simple SVG can help, include valid SVG in visual.svg_code.
- SVG must be simple, safe, educational, and must not contain scripts or external images.
- If no visual is needed, set visual.needed=false and svg_code="".
- Make questions ready for admin editing before publishing.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error:
          "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
      .maybeSingle();

    const isEditor =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow);

    if (!isEditor) {
      return json(403, {
        error: "Question Studio editor access required",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);
    const count = clamp(Number(body.count ?? 5), 1, 10);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "subject, topic and subtopic are required",
      });
    }

    if (!force) {
      const { data: existing } = await admin
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("created_at", { ascending: false });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          questions: existing,
          message:
            "Questions already exist for this subtopic. Use force=true to generate more.",
        });
      }
    }

    const { data: settings } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI is disabled in admin settings.",
      });
    }

    const priority: string[] | undefined =
      settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(
        r.provider,
        r.enabled &&
          (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now),
      );
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(
        buildMessages({
          subject,
          topic,
          subtopic,
          count,
          difficultyMix,
          questionType,
          includeVisuals,
        }),
        {
          priority,
          allowLovable,
          enabledMap,
          functionName: "generate-questions",
          userId: user.id,
          recordStatus: (provider, success, error) => {
            if (success) {
              admin
                .rpc("record_provider_success", { p_provider: provider })
                .then(() => {});
            } else {
              const msg = (error || "").toLowerCase();

              admin
                .rpc("record_provider_failure", {
                  p_provider: provider,
                  p_error: error || "error",
                  p_rate_limited: msg.includes("429") || msg.includes("rate"),
                  p_balance_issue:
                    msg.includes("402") ||
                    msg.includes("balance") ||
                    msg.includes("credit"),
                })
                .then(() => {});
            }
          },
        },
      );
    } catch (e) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_UNAVAILABLE",
        error: "All AI providers are temporarily unavailable. Try again later.",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_PARSE_ERROR",
        error: "AI returned an unparseable response. Try regenerating.",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    const rows = parsed.questions.map((q: any) => {
      const visual = q.visual || {};
      const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

      const marks = Number(q.marks || 1);
      const answerLines = Number(q.answer_space_lines || Math.max(3, marks + 1));

      return {
        subject,
        topic,
        subtopic,

        question_title: q.question_title || `${subtopic} Question`,
        question_text: q.question_text || "",
        student_instructions:
          q.student_instructions || "Answer the question in the space provided.",

        question_type: q.question_type || "short_answer",
        difficulty: q.difficulty || "medium",
        marks,
        time_limit_minutes: Number(q.time_limit_minutes || Math.max(1, marks)),

        assessment_objective: q.assessment_objective || "AO1 knowledge",
        command_word: q.command_word || "state",
        syllabus_skill: q.syllabus_skill || "",
        context: q.context || "",

        answer_space_type: q.answer_space_type || "lines",
        answer_space_lines: answerLines,
        answer_space_placeholder:
          q.answer_space_placeholder || "Write your answer here...",

        model_answer: q.model_answer || "",
        marking_points: ensureArray(q.marking_points),
        accepted_keywords: ensureArray(q.accepted_keywords),
        rejected_phrases: ensureArray(q.rejected_phrases),
        common_mistakes: ensureArray(q.common_mistakes),
        say_this_not_that: ensureArray(q.say_this_not_that),
        answer_checking_rules: ensureArray(q.answer_checking_rules),

        exam_skill_tested: q.exam_skill_tested || "",
        explanation: q.explanation || "",

        formula_required: Boolean(q.formula_required || false),
        formula_reference: q.formula_reference || "",
        diagram_required: Boolean(q.diagram_required || visual.needed || false),

        visual_prompt: visual.visual_prompt || "",
        visual_type: visual.visual_type || "none",
        visual_svg: svg,
        visual_image_url: "",
        visual_labels: ensureArray(visual.labels),

        status: "needs_review",
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

    const validRows = rows.filter((row: any) => row.question_text.trim().length > 0);

    if (validRows.length === 0) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI returned questions, but none had usable question text.",
      });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("zscribe_questions")
      .insert(validRows)
      .select();

    if (insertErr) {
      return json(500, {
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: chosen.provider,
        model: chosen.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      provider: chosen.provider,
      model: chosen.model,
      count: inserted?.length || 0,
      questions: inserted || validRows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});/// <reference lib="deno.ns" />

// generate-questions — Questions Studio generator.
// Creates original examiner-style Z-Scribe questions one subtopic at a time.
// Stores model answer, marking scheme, explanation, and answer-checking rules.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  callWithFallback,
  type ChatMsg,
} from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) {
    try {
      return JSON.parse(fence[1]);
    } catch {
      // continue
    }
  }

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function sanitizeSvg(svg: string) {
  let cleaned = String(svg || "").trim();

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace(
      "<svg",
      '<svg xmlns="http://www.w3.org/2000/svg"',
    );
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

const QUESTION_SCHEMA = `{
  "questions": [
    {
      "question_title": "short clear title",
      "question_text": "full original exam-style question",
      "student_instructions": "short instruction shown above the answer space",

      "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
      "difficulty": "easy|medium|hard|challenge",
      "marks": 2,
      "time_limit_minutes": 2,

      "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
      "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate",
      "syllabus_skill": "specific syllabus skill or idea tested",
      "context": "the situation/context used in the question",

      "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
      "answer_space_lines": 4,
      "answer_space_placeholder": "Write your answer here...",

      "model_answer": "clear model answer used for marking",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why this scores" }
      ],
      "accepted_keywords": ["keywords or phrases that should earn marks"],
      "rejected_phrases": ["wrong/weak phrases that should not earn marks"],
      "common_mistakes": ["mistakes students commonly make"],
      "say_this_not_that": [
        {
          "dont_write": "weak answer",
          "write_this": "better exam wording",
          "why_it_scores": "reason it earns marks"
        }
      ],
      "answer_checking_rules": [
        {
          "rule": "what the marker should check",
          "marks": 1,
          "required": true
        }
      ],

      "exam_skill_tested": "what exam skill this question tests",
      "explanation": "explanation used after marking to teach the student",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "describe the visual needed if any",
        "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
        "svg_code": "",
        "labels": []
      }
    }
  ]
}`;

function buildMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.
Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim these are official ECoL questions.

Use examiner logic:
syllabus point + command word + context + marks + marking points = exam-style question.

Every question must be useful for:
1. student practice,
2. automated answer checking,
3. admin editing,
4. marking feedback.

Reply with VALID JSON ONLY.
No markdown fences.
No explanation outside JSON.`;

  const user = `Create ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals where useful: ${args.includeVisuals ? "yes" : "no"}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

Rules:
- Fill EVERY field.
- Do not leave empty important fields.
- Do not generate hints.
- This is a Questions Studio, so every question must include an answer space.
- The answer space must match the question type:
  - short recall: short_text or lines
  - explanation: paragraph or lines
  - calculation: working_space
  - diagram labelling: diagram
  - data/table questions: table or lines
- The marking_points, model_answer, accepted_keywords, rejected_phrases, common_mistakes, answer_checking_rules, and explanation are very important because they will be used later to check students' answers.
- Every question must have a command word.
- Every question must have an assessment objective.
- Marks must match the depth of the answer.
- Use unfamiliar contexts where useful.
- Include formulas only when needed.
- For questions that need a diagram, graph, table, flowchart, or labelled image, set diagram_required=true.
- If include visuals is yes and a simple SVG can help, include valid SVG in visual.svg_code.
- SVG must be simple, safe, educational, and must not contain scripts or external images.
- If no visual is needed, set visual.needed=false and svg_code="".
- Make questions ready for admin editing before publishing.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error:
          "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
      .maybeSingle();

    const isEditor =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow);

    if (!isEditor) {
      return json(403, {
        error: "Question Studio editor access required",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);
    const count = clamp(Number(body.count ?? 5), 1, 10);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "subject, topic and subtopic are required",
      });
    }

    if (!force) {
      const { data: existing } = await admin
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("created_at", { ascending: false });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          questions: existing,
          message:
            "Questions already exist for this subtopic. Use force=true to generate more.",
        });
      }
    }

    const { data: settings } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI is disabled in admin settings.",
      });
    }

    const priority: string[] | undefined =
      settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(
        r.provider,
        r.enabled &&
          (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now),
      );
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(
        buildMessages({
          subject,
          topic,
          subtopic,
          count,
          difficultyMix,
          questionType,
          includeVisuals,
        }),
        {
          priority,
          allowLovable,
          enabledMap,
          functionName: "generate-questions",
          userId: user.id,
          recordStatus: (provider, success, error) => {
            if (success) {
              admin
                .rpc("record_provider_success", { p_provider: provider })
                .then(() => {});
            } else {
              const msg = (error || "").toLowerCase();

              admin
                .rpc("record_provider_failure", {
                  p_provider: provider,
                  p_error: error || "error",
                  p_rate_limited: msg.includes("429") || msg.includes("rate"),
                  p_balance_issue:
                    msg.includes("402") ||
                    msg.includes("balance") ||
                    msg.includes("credit"),
                })
                .then(() => {});
            }
          },
        },
      );
    } catch (e) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_UNAVAILABLE",
        error: "All AI providers are temporarily unavailable. Try again later.",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_PARSE_ERROR",
        error: "AI returned an unparseable response. Try regenerating.",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    const rows = parsed.questions.map((q: any) => {
      const visual = q.visual || {};
      const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

      const marks = Number(q.marks || 1);
      const answerLines = Number(q.answer_space_lines || Math.max(3, marks + 1));

      return {
        subject,
        topic,
        subtopic,

        question_title: q.question_title || `${subtopic} Question`,
        question_text: q.question_text || "",
        student_instructions:
          q.student_instructions || "Answer the question in the space provided.",

        question_type: q.question_type || "short_answer",
        difficulty: q.difficulty || "medium",
        marks,
        time_limit_minutes: Number(q.time_limit_minutes || Math.max(1, marks)),

        assessment_objective: q.assessment_objective || "AO1 knowledge",
        command_word: q.command_word || "state",
        syllabus_skill: q.syllabus_skill || "",
        context: q.context || "",

        answer_space_type: q.answer_space_type || "lines",
        answer_space_lines: answerLines,
        answer_space_placeholder:
          q.answer_space_placeholder || "Write your answer here...",

        model_answer: q.model_answer || "",
        marking_points: ensureArray(q.marking_points),
        accepted_keywords: ensureArray(q.accepted_keywords),
        rejected_phrases: ensureArray(q.rejected_phrases),
        common_mistakes: ensureArray(q.common_mistakes),
        say_this_not_that: ensureArray(q.say_this_not_that),
        answer_checking_rules: ensureArray(q.answer_checking_rules),

        exam_skill_tested: q.exam_skill_tested || "",
        explanation: q.explanation || "",

        formula_required: Boolean(q.formula_required || false),
        formula_reference: q.formula_reference || "",
        diagram_required: Boolean(q.diagram_required || visual.needed || false),

        visual_prompt: visual.visual_prompt || "",
        visual_type: visual.visual_type || "none",
        visual_svg: svg,
        visual_image_url: "",
        visual_labels: ensureArray(visual.labels),

        status: "needs_review",
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

    const validRows = rows.filter((row: any) => row.question_text.trim().length > 0);

    if (validRows.length === 0) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI returned questions, but none had usable question text.",
      });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("zscribe_questions")
      .insert(validRows)
      .select();

    if (insertErr) {
      return json(500, {
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: chosen.provider,
        model: chosen.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      provider: chosen.provider,
      model: chosen.model,
      count: inserted?.length || 0,
      questions: inserted || validRows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});/// <reference lib="deno.ns" />

// generate-questions — Questions Studio generator.
// Creates original examiner-style Z-Scribe questions one subtopic at a time.
// Stores model answer, marking scheme, explanation, and answer-checking rules.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  callWithFallback,
  type ChatMsg,
} from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) {
    try {
      return JSON.parse(fence[1]);
    } catch {
      // continue
    }
  }

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function sanitizeSvg(svg: string) {
  let cleaned = String(svg || "").trim();

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace(
      "<svg",
      '<svg xmlns="http://www.w3.org/2000/svg"',
    );
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

const QUESTION_SCHEMA = `{
  "questions": [
    {
      "question_title": "short clear title",
      "question_text": "full original exam-style question",
      "student_instructions": "short instruction shown above the answer space",

      "question_type": "multiple_choice|short_answer|structured|essay|calculation|diagram_labeling|data_response|practical",
      "difficulty": "easy|medium|hard|challenge",
      "marks": 2,
      "time_limit_minutes": 2,

      "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
      "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate",
      "syllabus_skill": "specific syllabus skill or idea tested",
      "context": "the situation/context used in the question",

      "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram",
      "answer_space_lines": 4,
      "answer_space_placeholder": "Write your answer here...",

      "model_answer": "clear model answer used for marking",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why this scores" }
      ],
      "accepted_keywords": ["keywords or phrases that should earn marks"],
      "rejected_phrases": ["wrong/weak phrases that should not earn marks"],
      "common_mistakes": ["mistakes students commonly make"],
      "say_this_not_that": [
        {
          "dont_write": "weak answer",
          "write_this": "better exam wording",
          "why_it_scores": "reason it earns marks"
        }
      ],
      "answer_checking_rules": [
        {
          "rule": "what the marker should check",
          "marks": 1,
          "required": true
        }
      ],

      "exam_skill_tested": "what exam skill this question tests",
      "explanation": "explanation used after marking to teach the student",

      "formula_required": false,
      "formula_reference": "",
      "diagram_required": false,

      "visual": {
        "needed": false,
        "visual_prompt": "describe the visual needed if any",
        "visual_type": "none|svg_diagram|graph|table|flowchart|labelled_diagram",
        "svg_code": "",
        "labels": []
      }
    }
  ]
}`;

function buildMessages(args: {
  subject: string;
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): ChatMsg[] {
  const system = `You are Z-Scribe Exam Question Engine.

You create ORIGINAL LGCSE-style exam questions for students in Lesotho.
Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim these are official ECoL questions.

Use examiner logic:
syllabus point + command word + context + marks + marking points = exam-style question.

Every question must be useful for:
1. student practice,
2. automated answer checking,
3. admin editing,
4. marking feedback.

Reply with VALID JSON ONLY.
No markdown fences.
No explanation outside JSON.`;

  const user = `Create ${args.count} original Z-Scribe exam-style questions.

Subject: ${args.subject}
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Difficulty mix: ${args.difficultyMix}
Question type: ${args.questionType}
Include visuals where useful: ${args.includeVisuals ? "yes" : "no"}

Return JSON with exactly this structure:
${QUESTION_SCHEMA}

Rules:
- Fill EVERY field.
- Do not leave empty important fields.
- Do not generate hints.
- This is a Questions Studio, so every question must include an answer space.
- The answer space must match the question type:
  - short recall: short_text or lines
  - explanation: paragraph or lines
  - calculation: working_space
  - diagram labelling: diagram
  - data/table questions: table or lines
- The marking_points, model_answer, accepted_keywords, rejected_phrases, common_mistakes, answer_checking_rules, and explanation are very important because they will be used later to check students' answers.
- Every question must have a command word.
- Every question must have an assessment objective.
- Marks must match the depth of the answer.
- Use unfamiliar contexts where useful.
- Include formulas only when needed.
- For questions that need a diagram, graph, table, flowchart, or labelled image, set diagram_required=true.
- If include visuals is yes and a simple SVG can help, include valid SVG in visual.svg_code.
- SVG must be simple, safe, educational, and must not contain scripts or external images.
- If no visual is needed, set visual.needed=false and svg_code="".
- Make questions ready for admin editing before publishing.`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error:
          "Missing Supabase env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (!user) {
      return json(401, { error: "Unauthorized" });
    }

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "question_editor"])
      .maybeSingle();

    const isEditor =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "question_editor" ||
      Boolean(roleRow);

    if (!isEditor) {
      return json(403, {
        error: "Question Studio editor access required",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subject = clean(body.subject || body.subjectKey || body.subject_key);
    const topic = clean(body.topic || body.topicId || body.topic_id);
    const subtopic = clean(body.subtopic);
    const count = clamp(Number(body.count ?? 5), 1, 10);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);

    if (!subject || !topic || !subtopic) {
      return json(400, {
        error: "subject, topic and subtopic are required",
      });
    }

    if (!force) {
      const { data: existing } = await admin
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("created_at", { ascending: false });

      if (existing && existing.length > 0) {
        return json(200, {
          source: "db",
          questions: existing,
          message:
            "Questions already exist for this subtopic. Use force=true to generate more.",
        });
      }
    }

    const { data: settings } = await admin
      .from("ai_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settings?.ai_enabled === false) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI is disabled in admin settings.",
      });
    }

    const priority: string[] | undefined =
      settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(
        r.provider,
        r.enabled &&
          (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now),
      );
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(
        buildMessages({
          subject,
          topic,
          subtopic,
          count,
          difficultyMix,
          questionType,
          includeVisuals,
        }),
        {
          priority,
          allowLovable,
          enabledMap,
          functionName: "generate-questions",
          userId: user.id,
          recordStatus: (provider, success, error) => {
            if (success) {
              admin
                .rpc("record_provider_success", { p_provider: provider })
                .then(() => {});
            } else {
              const msg = (error || "").toLowerCase();

              admin
                .rpc("record_provider_failure", {
                  p_provider: provider,
                  p_error: error || "error",
                  p_rate_limited: msg.includes("429") || msg.includes("rate"),
                  p_balance_issue:
                    msg.includes("402") ||
                    msg.includes("balance") ||
                    msg.includes("credit"),
                })
                .then(() => {});
            }
          },
        },
      );
    } catch (e) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_UNAVAILABLE",
        error: "All AI providers are temporarily unavailable. Try again later.",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return json(200, {
        questions: [],
        fallback: true,
        code: "AI_PARSE_ERROR",
        error: "AI returned an unparseable response. Try regenerating.",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    const rows = parsed.questions.map((q: any) => {
      const visual = q.visual || {};
      const svg = sanitizeSvg(visual.svg_code || q.visual_svg || "");

      const marks = Number(q.marks || 1);
      const answerLines = Number(q.answer_space_lines || Math.max(3, marks + 1));

      return {
        subject,
        topic,
        subtopic,

        question_title: q.question_title || `${subtopic} Question`,
        question_text: q.question_text || "",
        student_instructions:
          q.student_instructions || "Answer the question in the space provided.",

        question_type: q.question_type || "short_answer",
        difficulty: q.difficulty || "medium",
        marks,
        time_limit_minutes: Number(q.time_limit_minutes || Math.max(1, marks)),

        assessment_objective: q.assessment_objective || "AO1 knowledge",
        command_word: q.command_word || "state",
        syllabus_skill: q.syllabus_skill || "",
        context: q.context || "",

        answer_space_type: q.answer_space_type || "lines",
        answer_space_lines: answerLines,
        answer_space_placeholder:
          q.answer_space_placeholder || "Write your answer here...",

        model_answer: q.model_answer || "",
        marking_points: ensureArray(q.marking_points),
        accepted_keywords: ensureArray(q.accepted_keywords),
        rejected_phrases: ensureArray(q.rejected_phrases),
        common_mistakes: ensureArray(q.common_mistakes),
        say_this_not_that: ensureArray(q.say_this_not_that),
        answer_checking_rules: ensureArray(q.answer_checking_rules),

        exam_skill_tested: q.exam_skill_tested || "",
        explanation: q.explanation || "",

        formula_required: Boolean(q.formula_required || false),
        formula_reference: q.formula_reference || "",
        diagram_required: Boolean(q.diagram_required || visual.needed || false),

        visual_prompt: visual.visual_prompt || "",
        visual_type: visual.visual_type || "none",
        visual_svg: svg,
        visual_image_url: "",
        visual_labels: ensureArray(visual.labels),

        status: "needs_review",
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
    });

    const validRows = rows.filter((row: any) => row.question_text.trim().length > 0);

    if (validRows.length === 0) {
      return json(200, {
        questions: [],
        fallback: true,
        error: "AI returned questions, but none had usable question text.",
      });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("zscribe_questions")
      .insert(validRows)
      .select();

    if (insertErr) {
      return json(500, {
        error: `Question save failed: ${insertErr.message}`,
      });
    }

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "question_studio",
        provider: chosen.provider,
        model: chosen.model,
        subject,
        topic,
        subtopic,
        estimated_tokens: Math.ceil(chosen.text.length / 4),
        created_at: new Date().toISOString(),
      })
      .then(() => {});

    return json(200, {
      source: "ai",
      provider: chosen.provider,
      model: chosen.model,
      count: inserted?.length || 0,
      questions: inserted || validRows,
    });
  } catch (e) {
    console.error("generate-questions error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});    if (!subjectName || !topicName || !subtopic) {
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
