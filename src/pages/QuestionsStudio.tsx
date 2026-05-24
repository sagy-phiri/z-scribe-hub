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
  CheckCircle2,
  Trash2,
  Plus,
  Shield,
  Target,
  Flame,
  Award,
  Zap,
  ImageIcon,
} from "lucide-react";

type QuestionStatus = "draft" | "needs_review" | "approved" | "published";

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

const cleanExamText = (value: any) =>
  String(value || "")
    .replace(/\bdiagram below\b/gi, "diagram above")
    .replace(/\bfigure below\b/gi, "figure above")
    .replace(/\bimage below\b/gi, "image above")
    .replace(/\btable below\b/gi, "table above")
    .replace(/\bdiagram shown below\b/gi, "diagram shown above")
    .replace(/\bfigure shown below\b/gi, "figure shown above")
    .replace(/\bimage shown below\b/gi, "image shown above")
    .replace(/\btable shown below\b/gi, "table shown above")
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
    .replace(/\bCaCO3\b/g, "CaCO₃")
    .replace(/([a-zA-Z0-9)])\^2/g, "$1²")
    .replace(/([a-zA-Z0-9)])\^3/g, "$1³")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+/g, "")
    .replace(/\[\s*(Visual|Diagram|Image|Figure)\s*[:\-][^\]]*\]/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const textSize = (text: string) => {
  if (text.length < 120) return "text-[1.35rem] leading-[1.55] sm:text-[1.55rem]";
  if (text.length < 260) return "text-[1.1rem] leading-[1.55] sm:text-[1.25rem]";
  if (text.length < 520) return "text-[0.98rem] leading-[1.5] sm:text-[1.05rem]";
  return "text-[0.9rem] leading-[1.45] max-h-[340px] overflow-y-auto pr-1";
};

const extractLabelLetters = (text: string) => {
  const source = String(text || "");

  const rangeMatch = source.match(
    /\b(?:label|labelled|labeled|parts?|letters?|structures?)\s+(?:from\s+)?([A-H])\s*(?:to|-|–)\s*([A-H])/i,
  );

  if (rangeMatch) {
    const start = rangeMatch[1].toUpperCase().charCodeAt(0);
    const end = rangeMatch[2].toUpperCase().charCodeAt(0);
    const letters: string[] = [];

    for (let code = Math.min(start, end); code <= Math.max(start, end); code++) {
      letters.push(String.fromCharCode(code));
    }

    return letters;
  }

  const listMatch = source.match(
    /\b(?:label|labelled|labeled|parts?|letters?|structures?)\s+((?:[A-H]\s*(?:,|and|&)?\s*){2,})/i,
  );

  if (listMatch) {
    const letters = listMatch[1].match(/\b[A-H]\b/gi) || [];
    return [...new Set(letters.map((x) => x.toUpperCase()))];
  }

  const letters = source.match(/\b[A-H]\b/g) || [];
  return [...new Set(letters.map((x) => x.toUpperCase()))].slice(0, 8);
};

const buildVisualPromptFromQuestion = (question: any) => {
  const partsText = Array.isArray(question?.question_parts)
    ? question.question_parts.map((p: any) => `${p.label || ""} ${p.question_text || ""}`).join("\n")
    : "";

  const baseText = [question?.question_stem, question?.question_text, partsText, question?.syllabus_content]
    .filter(Boolean)
    .join("\n");

  const labels =
    Array.isArray(question?.visual_labels) && question.visual_labels.length
      ? question.visual_labels
      : extractLabelLetters(baseText);

  const labelInstruction = labels.length
    ? `The diagram must use ONLY these label letters: ${labels.join(", ")}. Do not write the real part names on the diagram.`
    : "Use short clear labels only where needed.";

  return {
    prompt: `
Create a clean LGCSE Biology exam-style diagram.

Subject: ${question?.subject || ""}
Topic: ${question?.topic || ""}
Subtopic: ${question?.subtopic || ""}

Question:
${baseText}

${labelInstruction}

Style:
- AI-generated image only.
- White background.
- Black exam-paper line art.
- Scientifically accurate.
- Large and readable on a phone.
- No SVG.
- No template boxes.
- No cartoon style.
- No watermark.
- No long paragraph text inside the image.
`,
    labels,
  };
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
    const { data, error } = await (supabase as any)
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

  const renumberQuestions = async (preferredId?: string) => {
    const { data, error } = await (supabase as any)
      .from("zscribe_questions")
      .select("id, created_at, display_order, question_title")
      .eq("subject", subjectName)
      .eq("topic", topicName)
      .eq("subtopic", subtopic)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      toast.error(error.message);
      return [];
    }

    const sorted = sortQuestions(data || []);

    await Promise.all(
      sorted.map((row, index) => {
        const nextNumber = index + 1;

        return (supabase as any)
          .from("zscribe_questions")
          .update({
            display_order: nextNumber,
            question_title: `Question ${nextNumber}`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      }),
    );

    return await loadQuestions(preferredId);
  };

  const refreshList = async () => {
    let q = (supabase as any)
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
        generateImages: true,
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

    const { data, error } = await (supabase as any)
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

    await renumberQuestions();

    const nextNumber = questions.length + 1;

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

    const { data, error } = await (supabase as any).from("zscribe_questions").insert(row).select().single();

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

    const deletedId = selectedQuestion.id;
    const remaining = questions.filter((q) => q.id !== deletedId);
    const preferredId = remaining[0]?.id || "";

    const { error } = await (supabase as any).from("zscribe_questions").delete().eq("id", deletedId);

    if (error) {
      toast.error(error.message);
      return;
    }

    await renumberQuestions(preferredId);

    toast.success("Deleted and renumbered");
    refreshList();
  };

  if (loading) return null;
  if (!canView) return <Navigate to="/" replace />;

  return (
    <LivingLayout>
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-4 py-4 sm:py-6 space-y-4">
        <header className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="rounded-xl bg-primary/15 p-2">
              <HelpCircle className="h-5 w-5 text-primary" />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold">Questions Studio</h1>
              <p className="text-xs text-muted-foreground">
                AI questions, AI diagrams, stem-first flow, and automatic numbering.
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
                Existing 5 + generate 20 = Question 6–25. Delete Question 3 and the rest renumber automatically.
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
                    <SelectItem value="yes">AI diagrams if useful</SelectItem>
                    <SelectItem value="no">No diagrams</SelectItem>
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
              <RefreshCcw className="h-4 w-4 animate-spin" /> Generating AI questions and diagrams…
            </CardContent>
          </Card>
        )}

        {questions.length > 0 && (
          <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-4">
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

                <div className="hidden xl:block space-y-2 max-h-[600px] overflow-y-auto">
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
                          {q.visual_image_url && (
                            <Badge variant="outline" className="text-[10px]">
                              AI image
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
              AI Visual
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
                value={question.visual_type === "ai_image" ? "ai_image" : "none"}
                options={["none", "ai_image"]}
                onChange={(v) =>
                  onSave({
                    visual_type: v,
                    visual_svg: "",
                    diagram_required: v === "ai_image",
                  })
                }
                disabled={!canEdit}
              />
            </div>

            <FieldText
              label="AI image prompt"
              value={question.visual_prompt || ""}
              onSave={(v) => onSave({ visual_prompt: v, visual_type: v ? "ai_image" : question.visual_type })}
              textarea
              disabled={!canEdit}
            />

            <Button
              size="sm"
              variant="outline"
              disabled={!canEdit}
              className="gap-1.5"
              onClick={async () => {
                const built = buildVisualPromptFromQuestion(question);
                const prompt = question.visual_prompt?.trim() || built.prompt;
                const labelLetters =
                  Array.isArray(question.visual_labels) && question.visual_labels.length
                    ? question.visual_labels
                    : built.labels;

                const questionText = [
                  question.question_stem,
                  question.question_text,
                  ...(Array.isArray(question.question_parts)
                    ? question.question_parts.map((p: any) => p.question_text)
                    : []),
                ]
                  .filter(Boolean)
                  .join("\n");

                const t = toast.loading("Generating AI diagram…");

                const { data, error } = await supabase.functions.invoke("generate-diagram", {
                  body: {
                    prompt,
                    questionText,
                    labelLetters,
                    subject: question.subject,
                    topic: question.topic,
                    subtopic: question.subtopic,
                    visualType: "ai_image",
                    forceRegenerate: true,
                    saveToVisuals: false,
                  },
                });

                toast.dismiss(t);

                if (error || data?.error) {
                  toast.error(data?.error || error?.message || "Failed");
                  return;
                }

                if (!data?.imageUrl) {
                  toast.error("No AI image URL returned");
                  return;
                }

                onSave({
                  visual_prompt: prompt,
                  visual_svg: "",
                  visual_image_url: data.imageUrl,
                  visual_labels: data.labels || labelLetters || [],
                  visual_type: "ai_image",
                  diagram_required: true,
                });

                toast.success(`Generated via ${data.provider || "AI"}`);
              }}
            >
              <RefreshCcw className="h-3.5 w-3.5" /> Regenerate AI diagram
            </Button>

            <FieldText
              label="AI image URL"
              value={question.visual_image_url || ""}
              onSave={(v) => onSave({ visual_image_url: v, visual_type: v ? "ai_image" : "none", visual_svg: "" })}
              disabled={!canEdit}
            />

            <JsonField
              label="Visual labels"
              value={question.visual_labels || []}
              onSave={(v) => onSave({ visual_labels: v })}
              disabled={!canEdit}
            />

            {question.visual_image_url ? (
              <div className="rounded-xl border bg-white p-2 overflow-auto">
                <img
                  src={question.visual_image_url}
                  alt="AI generated visual"
                  className="mx-auto max-h-[420px] w-full object-contain"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                No AI image yet. Click “Regenerate AI diagram”.
              </div>
            )}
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
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    setAnswers({});
  }, [question?.id]);

  const parts = Array.isArray(question?.question_parts) ? question.question_parts : [];
  const isMultipart = question?.question_format === "stem_parts" && parts.length > 0;

  const maxStep = isMultipart ? parts.length : 0;
  const isStemStep = isMultipart && step === 0;
  const activePart = isMultipart ? parts[Math.max(0, step - 1)] : null;

  const answeredCount = Object.values(answers).filter((v) => String(v || "").trim()).length;
  const totalAnswers = isMultipart ? Math.max(1, parts.length) : 1;
  const progress = Math.min(100, Math.round((answeredCount / totalAnswers) * 100));

  const questionNumber =
    question?.display_order || String(question?.question_title || "").match(/question\s+(\d+)/i)?.[1] || "";

  const currentQuestionText = isMultipart
    ? isStemStep
      ? cleanExamText(question?.question_stem || question?.context)
      : cleanExamText(activePart?.question_text)
    : cleanExamText(question?.question_text);

  const currentMarks = isMultipart && !isStemStep ? activePart?.marks || 1 : question?.marks || 1;

  const renderVisual = () => {
    const imageUrl = String(question?.visual_image_url || "").trim();

    if (!imageUrl) {
      if (!question?.diagram_required) return null;

      return (
        <div className="rounded-[1.45rem] bg-white p-5 text-center text-slate-500 shadow-sm">
          <ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-400" />
          <p className="text-sm font-semibold">No AI diagram generated yet.</p>
        </div>
      );
    }

    return (
      <div className="rounded-[1.45rem] bg-white p-3 overflow-hidden shadow-sm">
        <img
          src={imageUrl}
          alt="Question visual"
          className="
            mx-auto w-full object-contain
            min-h-[180px] max-h-[260px]
            md:min-h-[240px] md:max-h-[400px]
            lg:min-h-[300px] lg:max-h-[500px]
          "
        />
      </div>
    );
  };

  const renderAnswerBox = (id: string, placeholder?: string, lines?: number) => (
    <Textarea
      value={answers[id] || ""}
      onChange={(e) => setAnswers((prev) => ({ ...prev, [id]: e.target.value }))}
      placeholder={placeholder || question?.answer_space_placeholder || "Type your answer..."}
      className="
        resize-none rounded-[1.35rem] border-white/5 bg-[#090d17]
        text-base text-white placeholder:text-slate-500 focus-visible:ring-primary/60
        min-h-[140px] md:min-h-[170px] lg:min-h-[190px]
      "
      style={{
        minHeight: `${Math.max(4, Number(lines || question?.answer_space_lines || 4)) * 32}px`,
      }}
    />
  );

  return (
    <div
      className="
        mx-auto w-full overflow-hidden rounded-[2rem] border border-white/10
        bg-[#0d111c] text-white shadow-2xl
        max-w-[430px]
        sm:max-w-[560px]
        md:max-w-[760px]
        lg:max-w-[980px]
        xl:max-w-[1080px]
      "
    >
      <div className="relative overflow-hidden">
        <div className="absolute -right-20 -top-20 h-44 w-44 rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute -bottom-24 -left-20 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative p-5 md:p-6 lg:p-7">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/20 shadow-lg shadow-primary/20 md:h-14 md:w-14">
              <Award className="h-6 w-6 text-primary md:h-7 md:w-7" />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-xl font-black leading-tight md:text-2xl">
                {question?.subtopic || "Practice"}
              </h3>
              <p className="text-sm text-slate-400 md:text-base">Focus Mode • Practice</p>
            </div>

            <div className="flex items-center gap-3 text-sm text-slate-300">
              <button
                type="button"
                className="flex items-center gap-1"
                onClick={() => {
                  setAnswers({});
                  setStep(0);
                }}
              >
                <RefreshCcw className="h-4 w-4" />
                Reset
              </button>
              <span className="text-xl leading-none text-slate-500">×</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-base font-bold md:gap-6 md:text-lg">
            <span className="flex items-center gap-1 text-primary">
              <Zap className="h-5 w-5" /> 0 XP
            </span>
            <span className="flex items-center gap-1 text-orange-400">
              <Flame className="h-5 w-5" /> 0 streak
            </span>
            <span className="text-slate-400">0/0 correct</span>
          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="border-t border-white/5 px-5 pb-5 pt-6 md:px-6 md:pb-6 lg:px-7 lg:pb-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Badge className="rounded-full bg-primary/20 px-4 py-1 text-sm font-black text-primary hover:bg-primary/20">
              {isMultipart && !isStemStep
                ? `Question ${questionNumber}${activePart?.label || ""}`
                : `Question ${questionNumber || ""}`}
            </Badge>

            <div className="flex items-center gap-2">
              <Badge className="rounded-full bg-emerald-500/20 px-4 py-1 text-sm font-black capitalize text-emerald-300 hover:bg-emerald-500/20">
                {question?.difficulty || "medium"}
              </Badge>
              <Badge className="rounded-full bg-primary/20 px-4 py-1 text-sm font-black text-primary hover:bg-primary/20">
                {currentMarks} marks
              </Badge>
            </div>
          </div>

          {question?.syllabus_content && (
            <div className="mb-5 rounded-[1.35rem] border border-blue-400/20 bg-blue-500/10 p-4 text-blue-200 md:p-5">
              <p className="whitespace-pre-wrap text-[1rem] font-bold leading-relaxed md:text-[1.05rem]">
                {cleanExamText(question.syllabus_content)}
              </p>
            </div>
          )}

          <div
            onTouchStart={(e) => {
              const x = e.touches[0].clientX;
              (e.currentTarget as any).dataset.startX = String(x);
            }}
            onTouchEnd={(e) => {
              if (!isMultipart) return;

              const startX = Number((e.currentTarget as any).dataset.startX || 0);
              const endX = e.changedTouches[0].clientX;
              const diff = endX - startX;

              if (Math.abs(diff) < 60) return;
              if (diff < 0) setStep((s) => Math.min(maxStep, s + 1));
              if (diff > 0) setStep((s) => Math.max(0, s - 1));
            }}
            className="space-y-5"
          >
            {isMultipart && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    step === 0 ? "bg-primary text-white" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  Stem
                </button>

                {parts.map((part: any, index: number) => (
                  <button
                    key={part?.id || index}
                    type="button"
                    onClick={() => setStep(index + 1)}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      step === index + 1 ? "bg-primary text-white" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {String(part?.label || `(${String.fromCharCode(97 + index)})`)
                      .replace(/[()]/g, "")
                      .toUpperCase()}
                  </button>
                ))}
              </div>
            )}

            <div
              className={
                isStemStep || !isMultipart
                  ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start"
                  : "space-y-5"
              }
            >
              {(isStemStep || !isMultipart) && renderVisual()}

              <div className="rounded-[1.45rem] border border-white/5 bg-[#111722] p-5 md:p-6">
                <p
                  className={`whitespace-pre-wrap font-black text-white ${textSize(
                    currentQuestionText,
                  )} md:text-[1.05rem] lg:text-[1.1rem]`}
                >
                  {currentQuestionText || "No question text yet."}
                </p>
              </div>
            </div>

            {isStemStep ? (
              <Button
                type="button"
                onClick={() => setStep(1)}
                className="h-14 w-full rounded-[1.25rem] bg-primary text-base font-black md:text-lg"
              >
                Start Question →
              </Button>
            ) : (
              <>
                <p className="text-base text-slate-400 md:text-lg">
                  {cleanExamText(question?.student_instructions) || "Answer the question in the space provided."}
                </p>

                {renderAnswerBox(
                  isMultipart ? activePart?.id || `part-${step}` : "single",
                  isMultipart ? activePart?.placeholder : question?.answer_space_placeholder,
                  isMultipart ? activePart?.answer_space_lines : question?.answer_space_lines,
                )}

                {isMultipart && (
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep((s) => Math.max(0, s - 1))}
                      className="h-11 rounded-xl border-white/10 bg-transparent text-white hover:bg-white/10"
                    >
                      ← Back
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={step >= maxStep}
                      onClick={() => setStep((s) => Math.min(maxStep, s + 1))}
                      className="h-11 rounded-xl border-white/10 bg-transparent text-white hover:bg-white/10"
                    >
                      Skip
                    </Button>

                    <Button
                      type="button"
                      onClick={() => {
                        if (step >= maxStep) {
                          toast.info("Preview only — submit is disabled here.");
                        } else {
                          setStep((s) => Math.min(maxStep, s + 1));
                        }
                      }}
                      className="h-11 rounded-xl bg-primary font-bold"
                    >
                      {step >= maxStep ? "Submit" : "Next"}
                    </Button>
                  </div>
                )}

                {!isMultipart && (
                  <Button
                    type="button"
                    onClick={() => toast.info("Preview only — submit is disabled here.")}
                    disabled={!String(answers.single || "").trim()}
                    className="h-14 w-full rounded-[1.25rem] bg-primary text-base font-black md:text-lg"
                  >
                    <CheckCircle2 className="mr-2 h-5 w-5" />
                    Submit Answer
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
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

export default QuestionsStudio;
