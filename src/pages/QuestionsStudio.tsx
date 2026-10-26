import { useEffect, useMemo, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  FileQuestion,
  Eye,
  Settings2,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";

import ExamAuthoring, { AuthoringStepper, CommissionFields } from "@/components/ExamAuthoring";
import StudentText from "@/components/StudentText";
import { DEFAULT_COMMISSION, EMPTY_QA, EMPTY_VERIFICATION, MATHS_DIAGRAM_TYPES, encodeExamMetadata, readExamMetadata, type ExamCommission } from "@/lib/examStudio";
import { useStudioPipeline } from "@/hooks/useStudioPipeline";
import { useExaminerLiveRefresh } from "@/hooks/useExaminerLiveRefresh";
import { StudioAutonomy, StudioTelemetry } from "@/components/StudioAutonomy";
import StudioSyllabus from "@/components/StudioSyllabus";
import QuestionsAutopilot from "@/components/QuestionsAutopilot";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import StudioAssessmentInspector from "@/components/StudioAssessmentInspector";
import LivingLayout from "@/components/LivingLayout";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { supabase } from "@/integrations/supabase/client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

type QuestionPart = {
  label?: string;
  question_text?: string;
  marks?: number;
  command_word?: string;
  model_answer?: string;
  marking_points?: any[];
  answer_checking_rules?: any[];
};

type ZscribeQuestion = {
  id: string;
  subject: string;
  topic: string;
  subtopic: string;

  question_title?: string;
  question_stem?: string;
  question_text?: string;
  question_parts?: QuestionPart[];

  student_instructions?: string;
  question_type?: string;
  difficulty?: string;
  marks?: number;
  time_limit_minutes?: number;

  assessment_objective?: string;
  command_word?: string;
  syllabus_content?: string;
  syllabus_skill?: string;
  context?: string;

  answer_space_type?: string;
  answer_space_lines?: number;
  answer_space_placeholder?: string;

  model_answer?: string;
  marking_points?: any[];
  accepted_keywords?: any[];
  rejected_phrases?: any[];
  common_mistakes?: any[];
  say_this_not_that?: any[];
  answer_checking_rules?: any[];
  exam_skill_tested?: string;
  explanation?: string;

  formula_required?: boolean;
  formula_reference?: string;

  diagram_required?: boolean;
  visual_ready?: boolean;
  visual_type?: string;
  visual_title?: string;
  visual_prompt?: string;
  visual_image_url?: string;
  visual_svg?: string;
  visual_labels?: any[];

  // Biology Studio v3 — image upload + diagram fields
  diagram_type?: string;
  diagram_prompt?: string;
  image_url?: string;
  image_alt_text?: string;
  published_at?: string;

  status?: string;
  generated_by_provider?: string;
  generated_by_model?: string;
  created_at?: string;
  updated_at?: string;
};

// Curated Biology diagram catalogue for the Visuals tab
const BIOLOGY_DIAGRAM_TYPES: { value: string; label: string; structures: string }[] = [
  { value: "none", label: "No diagram", structures: "" },
  { value: "plant_cell", label: "Plant cell", structures: "cell wall, cell membrane, nucleus, cytoplasm, chloroplasts, large vacuole, mitochondria" },
  { value: "animal_cell", label: "Animal cell", structures: "cell membrane, nucleus, cytoplasm, mitochondria, small vacuoles" },
  { value: "specialised_cell", label: "Specialised cell (red blood / root hair / nerve / sperm / palisade)", structures: "key adaptation features for the chosen specialised cell" },
  { value: "microscope_specimen", label: "Microscope specimen", structures: "outlined cells as seen under a light microscope, with scale bar" },
  { value: "osmosis_setup", label: "Osmosis setup (potato / visking tubing)", structures: "potato cylinders or visking tubing in different sucrose concentrations, labels for solutions" },
  { value: "enzyme_setup", label: "Enzyme experiment setup", structures: "water bath, test tubes, substrate, enzyme, thermometer, timing apparatus" },
  { value: "enzyme_graph", label: "Enzyme activity graph", structures: "axes (rate of reaction vs temperature OR pH), curve showing optimum and denaturation, blank label points" },
  { value: "food_test", label: "Food test setup", structures: "test tubes, reagent, water bath if needed, sample, colour-change indicator (unlabelled)" },
  { value: "alimentary_canal", label: "Alimentary canal", structures: "mouth, oesophagus, stomach, small intestine, large intestine, rectum, anus, liver, pancreas" },
  { value: "tooth", label: "Tooth structure", structures: "enamel, dentine, pulp cavity, gum, root, cement, nerve, blood vessel" },
  { value: "villus", label: "Villus", structures: "epithelial cells, microvilli, capillary network, lacteal, goblet cells" },
  { value: "leaf_cross_section", label: "Leaf cross-section", structures: "upper epidermis, palisade mesophyll, spongy mesophyll, xylem, phloem, stomata, guard cells, cuticle" },
  { value: "stomata", label: "Stomata", structures: "guard cells, stomatal pore, epidermal cells (open and closed states)" },
  { value: "photosynthesis_experiment", label: "Photosynthesis experiment", structures: "aquatic plant, beaker, light source, gas collection apparatus or destarching setup" },
  { value: "potometer", label: "Transpiration / potometer setup", structures: "leafy shoot, capillary tube, reservoir, scale, air bubble, water" },
  { value: "vascular_tissue", label: "Root / stem / leaf vascular tissue", structures: "xylem, phloem, cambium, cortex, epidermis arrangement" },
  { value: "heart", label: "Heart structure", structures: "right atrium, right ventricle, left atrium, left ventricle, aorta, pulmonary artery, pulmonary vein, vena cava, valves (tricuspid, bicuspid, semilunar)" },
  { value: "blood_vessels", label: "Blood vessels", structures: "artery, vein, capillary cross-sections showing lumen, muscle/elastic walls, valves in vein" },
  { value: "blood_cells", label: "Blood cells", structures: "red blood cells, white blood cells (phagocyte, lymphocyte), platelets" },
  { value: "respiratory_system", label: "Respiratory system", structures: "nasal cavity, larynx, trachea, bronchi, bronchioles, alveoli, diaphragm, ribs, intercostal muscles" },
  { value: "alveolus", label: "Alveolus", structures: "alveolus, capillary, red blood cell, thin moist wall, diffusion of O2 and CO2 (no answers labelled)" },
  { value: "kidney", label: "Kidney", structures: "cortex, medulla, pelvis, ureter, renal artery, renal vein" },
  { value: "nephron", label: "Nephron (kidney tubule)", structures: "Bowman's capsule, glomerulus, proximal tubule, loop of Henle, distal tubule, collecting duct" },
  { value: "skin", label: "Skin structure", structures: "epidermis, dermis, sweat gland, hair, hair erector muscle, blood vessels, sensory receptor, fatty layer" },
  { value: "eye", label: "Eye structure", structures: "cornea, iris, pupil, lens, ciliary muscle, suspensory ligament, retina, optic nerve, sclera, choroid" },
  { value: "reflex_arc", label: "Reflex arc", structures: "stimulus, receptor, sensory neurone, relay neurone in spinal cord, motor neurone, effector, response (label lines blank)" },
  { value: "flower", label: "Flower structure", structures: "petal, sepal, stamen (anther + filament), carpel (stigma, style, ovary), ovule, receptacle" },
  { value: "male_reproductive", label: "Male reproductive system", structures: "testis, scrotum, sperm duct, prostate gland, urethra, penis" },
  { value: "female_reproductive", label: "Female reproductive system", structures: "ovary, oviduct (fallopian tube), uterus, cervix, vagina" },
  { value: "placenta", label: "Placenta / foetus", structures: "placenta, umbilical cord, amniotic sac, amniotic fluid, uterus wall, foetus" },
  { value: "mitosis_meiosis", label: "Mitosis / meiosis concept diagram", structures: "parent cell, chromosome behaviour, daughter cells (count and chromosome number)" },
  { value: "genetic_cross", label: "Genetic cross / Punnett square", structures: "parental phenotypes, gametes, Punnett grid, offspring genotypes/phenotypes (blank for learners)" },
  { value: "food_web", label: "Food chain / food web", structures: "producers, primary/secondary/tertiary consumers, arrows showing energy flow" },
  { value: "pyramid", label: "Pyramid of numbers / biomass", structures: "horizontal bars for trophic levels, correct proportions" },
  { value: "carbon_cycle", label: "Carbon cycle", structures: "photosynthesis, respiration, combustion, decomposition, fossil fuels, CO2 in atmosphere (arrows)" },
  { value: "nitrogen_cycle", label: "Nitrogen cycle", structures: "nitrogen-fixing bacteria, nitrifying bacteria, denitrifying bacteria, decomposers, plants, animals, ammonia, nitrates" },
  { value: "population_graph", label: "Population growth graph", structures: "lag, log/exponential, stationary, death phases with axes labelled (time vs population)" },
  { value: "custom", label: "Custom diagram", structures: "" },
];

function buildDiagramPrompt(diagramType: string, subtopic: string, topic: string, subject = "Biology"): string {
  const meta = [...BIOLOGY_DIAGRAM_TYPES, ...MATHS_DIAGRAM_TYPES].find((d) => d.value === diagramType);
  if (!meta || diagramType === "none") return "";
  if (diagramType === "custom") {
    return `Create a clean black-and-white ${subject} exam diagram for the subtopic "${subtopic}" (${topic}). Describe exactly which structures must be visible. Leave label lines blank for learners to complete. Do not include answers on the image. Use simple clear lines, no shading unless needed, no decorative background.`;
  }
  return `Create a clean black-and-white ${subject} exam diagram of ${meta.label.toLowerCase()} for the subtopic "${subtopic}" (${topic}). The diagram must clearly show: ${meta.structures}. Draw label lines pointing to each structure but leave them blank for learners to complete. Do not include answers, callouts, or watermarks on the image. Use simple clear lines, minimal shading, white background, no decorative elements.`;
}

function suggestAltText(diagramType: string, subtopic: string, subject = "Biology"): string {
  const meta = [...BIOLOGY_DIAGRAM_TYPES, ...MATHS_DIAGRAM_TYPES].find((d) => d.value === diagramType);
  if (!meta || diagramType === "none") return "";
  return `Unlabelled ${subject} diagram of ${meta.label.toLowerCase()} for ${subtopic}`;
}

type DebugState = {
  requested?: number | string;
  returned?: number | string;
  generated?: number | string;
  rejected?: number | string;
  loadedInUI?: number;
  provider?: string;
  model?: string;
  failedQualityReasons?: any[];
  fallbackUsed?: boolean;
  badRowsBlocked?: boolean;
  backendSubject?: string;
  backendTopic?: string;
  backendSubtopic?: string;
  selectedSubject?: string;
  selectedTopic?: string;
  selectedSubtopic?: string;
};

// Build the Studio's subject → topic → subtopics map from the SAME source of
// truth the learner uses (`src/data/subjects.ts`). This guarantees that the
// topic / subtopic strings stored on `zscribe_questions` match exactly what
// the practice page queries for, so published questions actually surface
// under the correct subtopic. It also exposes ALL Biology topics & subtopics
// from the LGCSE syllabus instead of the previous 5-topic hardcoded subset.
import { subjects as APP_SUBJECTS } from "@/data/subjects";

const SUBJECTS: Record<string, Record<string, string[]>> = (() => {
  const out: Record<string, Record<string, string[]>> = {};
  for (const subject of Object.values(APP_SUBJECTS)) {
    const topicMap: Record<string, string[]> = {};
    for (const topic of subject.topics) {
      topicMap[topic.name] = [...topic.subtopics];
    }
    out[subject.name] = topicMap;
  }
  return out;
})();

// subject name + topic name -> topic_id (slug) used by syllabus_content_points
const TOPIC_ID_MAP: Record<string, Record<string, string>> = (() => {
  const out: Record<string, Record<string, string>> = {};
  for (const subject of Object.values(APP_SUBJECTS)) {
    const m: Record<string, string> = {};
    for (const topic of subject.topics) m[topic.name] = topic.id;
    out[subject.name] = m;
  }
  return out;
})();


function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown): any[] {
  if (Array.isArray(value)) return value;

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [value.trim()];
    }
  }

  return [];
}

const BLOCKED_GENERATED_PHRASES = [
  "is a Biology syllabus area",
  "Explain explanation",
  "Describe identify",
  "using correct keywords",
  "Answer part A using the information given in the stem",
  "Answer part B using the information given in the stem",
  "No part question text yet",
  "A correct answer should include",
  "basic recall",
  "application to a biological situation",
  "explanation using correct keywords",
];

function hasBlockedGeneratedPhrase(value: unknown): boolean {
  const text = JSON.stringify(value ?? "").toLowerCase();
  return BLOCKED_GENERATED_PHRASES.some((phrase) => text.includes(phrase.toLowerCase()));
}

function isBlockedGeneratedQuestion(q: ZscribeQuestion) {
  return hasBlockedGeneratedPhrase({
    question_text: q.question_text,
    question_stem: q.question_stem,
    question_parts: q.question_parts,
    model_answer: q.model_answer,
    marking_points: q.marking_points,
    syllabus_content: q.syllabus_content,
  });
}

function replaceBelowWithAbove(text: string) {
  return clean(text).replace(
    /(diagram|figure|image|table|graph) below/gi,
    (_m, w) => `${w} above`,
  );
}

function toJsonText(value: unknown) {
  try {
    return JSON.stringify(value ?? [], null, 2);
  } catch {
    return "[]";
  }
}

function parseJsonText(value: string, fallback: any[] = []) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function formatMathText(input: string) {
  let text = replaceBelowWithAbove(input);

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
    "+": "⁺",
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

  text = text.replace(/\^(-?\d+)/g, (_, power: string) =>
    power
      .split("")
      .map((char) => superscriptMap[char] || char)
      .join(""),
  );

  const compounds = ["H2O", "CO2", "O2", "H2SO4", "Na2CO3", "CaCO3", "CH4", "NH3", "NO3", "SO4"];

  compounds.forEach((compound) => {
    const pretty = compound.replace(/\d/g, (d) => subscriptMap[d] || d);
    text = text.split(compound).join(pretty);
  });

  return text;
}

function getQuestionTextClass(text: string) {
  const len = clean(text).length;

  if (len < 120) return "text-lg md:text-xl leading-relaxed";
  if (len < 300) return "text-base md:text-lg leading-relaxed";
  if (len < 600) return "text-sm md:text-base leading-7";

  return "text-sm leading-6 max-h-56 overflow-y-auto pr-2";
}

function getDisplayQuestionText(q: ZscribeQuestion | null) {
  if (!q) return "";

  const parts = ensureArray(q.question_parts) as QuestionPart[];

  if (parts.length >= 2 && parts.every((part) => clean(part.question_text))) {
    return parts
      .map((part, index) => {
        const label = clean(part.label) || String.fromCharCode(65 + index);
        const text = replaceBelowWithAbove(clean(part.question_text));
        const marks = Number(part.marks || 1);

        if (!text) return "";

        return `(${label.toLowerCase()}) ${text} [${marks}]`;
      })
      .filter(Boolean)
      .join("\n\n");
  }

  if (parts.length === 1 && clean(parts[0].question_text)) {
    return replaceBelowWithAbove(clean(parts[0].question_text));
  }

  const rawText = replaceBelowWithAbove(clean(q.question_text));

  if (rawText && !rawText.toLowerCase().includes("no question text")) {
    return rawText;
  }

  return "";
}

function getRequiredMissing(q: ZscribeQuestion | null) {
  if (!q) return [];

  const missing: string[] = [];

  if (!clean(q.question_text) && ensureArray(q.question_parts).length === 0) {
    missing.push("question text");
  }

  if (!clean(q.syllabus_content)) missing.push("syllabus content");
  if (!clean(q.context)) missing.push("context");
  if (!clean(q.model_answer)) missing.push("model answer");
  if (ensureArray(q.marking_points).length === 0) missing.push("marking points");

  if (ensureArray(q.answer_checking_rules).length === 0) {
    missing.push("answer checking rules");
  }

  if (!clean(q.explanation)) missing.push("explanation");

  return missing;
}

const QuestionsStudio = () => {
  const { isSuperAdmin, hasPermission, loading } = useAdminAccess();
  const { toast } = useToast();

  const [subject, setSubject] = useState("Mathematics");
  const [stage, setStage] = useState(2);
  const [panel, setPanel] = useState<"" | "editor" | "settings" | "coverage" | "activity" | "preview">("");
  const [studioTab, setStudioTab] = useState("question");
  const [commission, setCommission] = useState<ExamCommission>(DEFAULT_COMMISSION);
  const [topic, setTopic] = useState("Number");
  const [assessmentId, setAssessmentId] = useState("");
  const pipeline = useStudioPipeline(!loading && (isSuperAdmin || hasPermission("questions_studio.view")));
  const [subtopic, setSubtopic] = useState("Lock & Key Hypothesis");

  const [count, setCount] = useState(5);
  const [includeVisuals, setIncludeVisuals] = useState("yes");
  const [difficultyMix, setDifficultyMix] = useState("Exam-style mix");
  const [questionType, setQuestionType] = useState("Mixed");

  const [questions, setQuestions] = useState<ZscribeQuestion[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [debug, setDebug] = useState<DebugState>({ loadedInUI: 0 });

  const topics = useMemo(() => Object.keys(SUBJECTS[subject] || {}), [subject]);

  const subtopics = useMemo(() => SUBJECTS[subject]?.[topic] || [], [subject, topic]);

  const selected = useMemo(
    () => questions.find((q) => q.id === selectedId) || questions[0] || null,
    [questions, selectedId],
  );

  useEffect(() => {
    const saved = readExamMetadata(selected?.exam_skill_tested);
    if (saved) setCommission(saved.commission);
  }, [selected?.id, selected?.exam_skill_tested]);

  const displayQuestionText = useMemo(() => getDisplayQuestionText(selected), [selected]);

  const missing = useMemo(() => getRequiredMissing(selected), [selected]);

  const loadQuestions = async () => {
    if (!subject || !topic || !subtopic) return;

    const { data, error } = await supabase
      .from("zscribe_questions")
      .select("*")
      .eq("subject", subject)
      .eq("topic", topic)
      .eq("subtopic", subtopic)
      .order("created_at", { ascending: true });

    if (error) {
      toast({
        title: "Could not load questions",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    const rows = (data || []) as ZscribeQuestion[];

    setQuestions(rows);
    setSelectedId(rows[0]?.id || "");
    setAnswer("");

    setDebug((prev) => ({
      ...prev,
      loadedInUI: rows.length,
      selectedSubject: subject,
      selectedTopic: topic,
      selectedSubtopic: subtopic,
    }));
  };

  useEffect(() => {
    if (!topics.includes(topic)) {
      const nextTopic = topics[0] || "";
      setTopic(nextTopic);
      setSubtopic(SUBJECTS[subject]?.[nextTopic]?.[0] || "");
    }
  }, [subject, topics, topic]);

  useEffect(() => {
    if (!subtopics.includes(subtopic)) {
      setSubtopic(subtopics[0] || "");
    }
  }, [topic, subtopics, subtopic]);

  useEffect(() => {
    if (!loading && (isSuperAdmin || hasPermission("questions_studio.view"))) {
      loadQuestions();
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, topic, subtopic, loading, isSuperAdmin]);

  useExaminerLiveRefresh(async () => {
    const { data, error } = await supabase.from("zscribe_questions").select("*").eq("subject", subject).eq("topic", topic).eq("subtopic", subtopic).order("created_at");
    if (!error && data) setQuestions(data as ZscribeQuestion[]);
  }, !loading && (isSuperAdmin || hasPermission("questions_studio.view")));

  const generateQuestions = async () => {
    if (!subject || !topic || !subtopic) return;

    setBusy(true);
    setQuestions([]);
    setSelectedId("");
    setAnswer("");

    setDebug({
      requested: count,
      returned: "",
      loadedInUI: 0,
      provider: "",
      model: "",
      selectedSubject: subject,
      selectedTopic: topic,
      selectedSubtopic: subtopic,
    });

    try {
      const { data, error } = await supabase.functions.invoke("generate-questions-v2", {
        body: {
          subject,
          topic,
          topicId: TOPIC_ID_MAP[subject]?.[topic] || "",
          subtopic,
          count: Math.min(Math.max(Number(count || 1), 1), 20),
          difficultyMix,
          questionType,
          includeVisuals: includeVisuals === "yes",
          force: true,
        },
      });

      if (error) throw error;

      if (!data?.success) {
        setDebug((prev) => ({
          ...prev,
          requested: data?.requestedCount ?? prev.requested,
          returned: data?.generatedCount ?? data?.count ?? 0,
          generated: data?.generatedCount ?? 0,
          rejected: data?.rejectedCount ?? "",
          provider: data?.provider ?? "",
          model: data?.model ?? "",
          failedQualityReasons: data?.failedQualityReasons ?? [],
          fallbackUsed: Boolean(data?.fallbackUsed),
          badRowsBlocked: Boolean(data?.badRowsBlocked),
          backendSubject: data?.subject,
          backendTopic: data?.topic,
          backendSubtopic: data?.subtopic,
        }));
        throw new Error(data?.error || "Generation failed");
      }

      const returnedQuestions = (data.questions || []) as ZscribeQuestion[];

      setDebug({
        requested: data.requestedCount,
        returned: data.count,
        generated: data.generatedCount ?? data.count,
        rejected: data.rejectedCount ?? 0,
        loadedInUI: returnedQuestions.length,
        provider: data.provider,
        model: data.model,
        failedQualityReasons: data.failedQualityReasons ?? [],
        fallbackUsed: Boolean(data.fallbackUsed),
        badRowsBlocked: Boolean(data.badRowsBlocked),
        backendSubject: data.subject,
        backendTopic: data.topic,
        backendSubtopic: data.subtopic,
        selectedSubject: subject,
        selectedTopic: topic,
        selectedSubtopic: subtopic,
      });

      setQuestions(returnedQuestions);
      setSelectedId(returnedQuestions[0]?.id || "");

      toast({
        title: "Questions generated",
        description: `Generated ${data.count} questions.`,
      });

      const { data: freshRows, error: reloadError } = await supabase
        .from("zscribe_questions")
        .select("*")
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (reloadError) throw reloadError;

      const rows = (freshRows || []) as ZscribeQuestion[];

      setQuestions(rows);
      setSelectedId(rows[0]?.id || "");

      setDebug((prev) => ({
        ...prev,
        loadedInUI: rows.length,
      }));

      if (returnedQuestions.length > 0 && rows.length === 0) {
        toast({
          title: "Database mismatch",
          description:
            "Questions were returned by the function but not found in database for this subject/topic/subtopic.",
          variant: "destructive",
        });
      }
    } catch (e) {
      toast({
        title: "Generation failed",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const patchQuestion = async (patch: Partial<ZscribeQuestion>): Promise<boolean> => {
    if (!selected?.id) return false;

    const next = {
      ...selected,
      ...patch,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("zscribe_questions").update(patch).eq("id", selected.id);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return false;
    }
    setQuestions((prev) => prev.map((q) => (q.id === selected.id ? next : q)));
    toast({ title: "Saved", description: "Question updated." });
    return true;
  };

  const updatePart = (index: number, patch: Partial<QuestionPart>) => {
    if (!selected) return;

    const parts = [...(ensureArray(selected.question_parts) as QuestionPart[])];
    parts[index] = {
      ...parts[index],
      ...patch,
    };

    patchQuestion({ question_parts: parts });
  };

  const updateStatus = async (status: string) => {
    if (status === "published" && selected) {
      const hasImg = Boolean(selected.image_url || selected.visual_image_url);
      if (selected.diagram_required && !hasImg) {
        const ok = window.confirm(
          "This question needs a diagram but no image is attached. Publish without an image anyway?"
        );
        if (!ok) return;
      }
      const saved = await patchQuestion({ status, published_at: new Date().toISOString() } as any);
      if (!saved) return;
      toast({ title: "Published", description: "Question is now visible to students under this subtopic." });
      return;
    }
    await patchQuestion({ status });
  };

  const deleteQuestion = async () => {
    if (!selected?.id) return;

    const { error } = await supabase.from("zscribe_questions").delete().eq("id", selected.id);

    if (error) {
      toast({
        title: "Delete failed",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Deleted",
      description: "Question deleted.",
    });

    await loadQuestions();
  };

  const copyVisualPrompt = async () => {
    if (!selected?.visual_prompt) {
      toast({
        title: "No visual prompt",
        description: "This question does not have a visual prompt yet.",
      });
      return;
    }

    await navigator.clipboard.writeText(selected.visual_prompt);

    toast({
      title: "Copied",
      description: "Visual prompt copied. Paste it to ChatGPT to generate the image.",
    });
  };

  const addManual = async () => {
    const { data, error } = await supabase
      .from("zscribe_questions")
      .insert({
        subject,
        topic,
        subtopic,
        question_title: `Question ${questions.length + 1}`,
        question_stem: "",
        question_text: "Write your question text here.",
        question_parts: [],
        student_instructions: "Answer the question in the space provided.",
        question_type: "short_answer",
        difficulty: "medium",
        marks: subject === "Mathematics" ? commission.marks : 1,
        time_limit_minutes: 1,
        assessment_objective: subject === "Mathematics" ? commission.ao : "AO1 knowledge",
        exam_skill_tested: subject === "Mathematics" ? encodeExamMetadata({ commission, verification: EMPTY_VERIFICATION, qa: EMPTY_QA }) : null,
        command_word: "state",
        syllabus_content: `${subtopic} under ${topic}.`,
        syllabus_skill: `Use correct knowledge about ${subtopic}.`,
        context: `This question is based on ${subtopic}.`,
        answer_space_type: "paragraph",
        answer_space_lines: 4,
        answer_space_placeholder: "Type your answer...",
        model_answer: "Add model answer here.",
        marking_points: [],
        accepted_keywords: [],
        rejected_phrases: [],
        common_mistakes: [],
        say_this_not_that: [],
        answer_checking_rules: [],
        explanation: "Add explanation after marking here.",
        diagram_required: false,
        visual_type: "none",
        visual_ready: false,
        visual_prompt: "",
        visual_image_url: "",
        visual_labels: [],
        status: "needs_review",
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Could not add question",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    setQuestions((prev) => [...prev, data as ZscribeQuestion]);
    setSelectedId(data.id);
  };

  if (loading) return null;

  if (!isSuperAdmin && !hasPermission("questions_studio.view")) {
    return <Navigate to="/" replace />;
  }

  return (
    <LivingLayout>
      <div className="exam-studio max-w-5xl mx-auto px-4 py-6 space-y-4">
        <header className="flex items-center gap-3 flex-wrap">
          <div className="bg-primary/15 rounded-xl p-2.5"><FileQuestion className="h-5 w-5 text-primary" /></div>
          <div className="flex-1 min-w-0"><h1 className="text-2xl font-heading font-bold">Questions Studio</h1></div>
          <Button variant="outline" size="sm" asChild><Link to="/admin/summary-studio">Summary Studio</Link></Button>
        </header>
        <Card>
          <CardContent className="pt-4 grid sm:grid-cols-3 gap-2">
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger aria-label="Subject">
                <SelectValue placeholder="Subject" />
              </SelectTrigger>
              <SelectContent>
                {Object.keys(SUBJECTS).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={topic} onValueChange={setTopic}>
              <SelectTrigger aria-label="Library topic">
                <SelectValue placeholder="Topic" />
              </SelectTrigger>
              <SelectContent>
                {topics.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={subtopic} onValueChange={setSubtopic}>
              <SelectTrigger aria-label="Library subtopic">
                <SelectValue placeholder="Subtopic" />
              </SelectTrigger>
              <SelectContent>
                {subtopics.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>


        <div className="flex flex-wrap gap-2 items-center">
          <Button onClick={generateQuestions} disabled={busy || !subtopic} className="gap-1.5">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Generate with AI</Button>
          <Button variant="outline" onClick={() => { if (selected) void patchQuestion({ question_title: selected.question_title, question_stem: selected.question_stem, question_text: selected.question_text }); }} disabled={!selected || busy} className="gap-1.5"><Save className="h-4 w-4" />Save</Button>
          <Button variant="outline" onClick={() => setPanel("preview")} disabled={!selected} className="gap-1.5"><Eye className="h-4 w-4" />Preview</Button>
          <Button variant="ghost" size="icon" aria-label="Generation settings" onClick={() => setPanel("settings")}><Settings2 className="h-4 w-4" /></Button>
          {selected && <Badge variant={selected.status === "published" ? "default" : "outline"}>{selected.status || "draft"}</Badge>}
        </div>
        <QuestionsAutopilot pipeline={pipeline} onCoverage={() => setPanel("coverage")} />
        {questions.length > 1 && <Select value={selected?.id ?? ""} onValueChange={id => { setSelectedId(id); setAnswer(""); }}><SelectTrigger aria-label="Active question"><SelectValue /></SelectTrigger><SelectContent>{questions.map((q, index) => <SelectItem key={q.id} value={q.id}>Question {index + 1} · {q.question_title || q.subtopic}</SelectItem>)}</SelectContent></Select>}
        {busy ? <Card><CardContent className="flex min-h-52 items-center justify-center gap-3 pt-6 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-primary" />Generating questions…</CardContent></Card> : selected ? <>
          <Card className="border-border/80 bg-card/85 shadow-sm">
            <CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><CardTitle className="text-base font-heading">{selected.question_title || "Question"}</CardTitle><Badge variant="outline" className="shrink-0">{selected.marks || 1} marks</Badge></div></CardHeader>
            <CardContent className="space-y-5">
              <QuestionContent question={selected} />
            </CardContent>
          </Card>
          <Card className="border-border/80 bg-card/85 shadow-sm"><CardContent className="pt-2 pb-2"><Accordion type="single" collapsible><AccordionItem value="scheme" className="border-0"><AccordionTrigger>Mark scheme</AccordionTrigger><AccordionContent><QuestionMarkScheme question={selected} /></AccordionContent></AccordionItem></Accordion></CardContent></Card>
          <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => { setStage(2); setPanel("editor"); }}>Edit question</Button><Button variant="outline" size="sm" onClick={() => updateStatus("approved")}><CheckCircle2 className="h-4 w-4 mr-1.5" />Approve</Button><Button size="sm" onClick={() => updateStatus("published")}><Send className="h-4 w-4 mr-1.5" />Publish</Button></div>
        </> : <Card><CardContent className="min-h-52 flex flex-col justify-center items-center gap-3 text-center pt-6"><FileQuestion className="h-9 w-9 text-primary/60" /><h2 className="font-heading font-semibold">No questions yet</h2><Button variant="outline" size="sm" onClick={addManual}><Plus className="h-4 w-4 mr-1.5" />Add a question</Button></CardContent></Card>}
        <div className="flex gap-3"><Button variant="link" size="sm" className="px-0" onClick={() => setPanel("activity")}>Generation activity</Button></div>
        <Dialog open={panel !== ""} onOpenChange={open => { if (!open) setPanel(""); }}>
          <DialogContent className="max-w-3xl w-[calc(100%-2rem)] max-h-[85dvh] overflow-y-auto rounded-xl">
            <DialogHeader><DialogTitle>{panel === "settings" ? "Generation settings" : panel === "coverage" ? "Syllabus coverage" : panel === "activity" ? "Generation activity" : panel === "preview" ? "Student preview" : "Edit question"}</DialogTitle><DialogDescription className="sr-only">Questions Studio</DialogDescription></DialogHeader>
            {panel === "settings" &&         <div>
          

          <div className="grid gap-3 sm:grid-cols-2">
            <Input aria-label="Number of questions" type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />

            <Select value={includeVisuals} onValueChange={setIncludeVisuals}>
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
                <SelectItem value="Exam-style mix">Exam-style mix</SelectItem>
                <SelectItem value="Easy">Easy</SelectItem>
                <SelectItem value="Medium">Medium</SelectItem>
                <SelectItem value="Hard">Hard</SelectItem>
                <SelectItem value="Challenge">Challenge</SelectItem>
              </SelectContent>
            </Select>

            <Select value={questionType} onValueChange={setQuestionType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Mixed">Mixed</SelectItem>
                <SelectItem value="Short answer">Short answer</SelectItem>
                <SelectItem value="Structured">Structured</SelectItem>
                <SelectItem value="Stem with parts">Stem with parts</SelectItem>
                <SelectItem value="Calculation">Calculation</SelectItem>
                <SelectItem value="Data response">Data response</SelectItem>
                <SelectItem value="Diagram labeling">Diagram labeling</SelectItem>
              </SelectContent>
            </Select>

            <Button className="md:col-span-2" onClick={generateQuestions} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              Generate
            </Button>

            <Button variant="outline" className="md:col-span-2" onClick={addManual}>
              <Plus className="mr-2 h-4 w-4" />
              Add manually
            </Button>
          </div></div>

}
            {panel === "coverage" && <><StudioAutonomy pipeline={pipeline} view="coverage" onInspect={id => { setAssessmentId(id); setPanel("activity"); }} onPoint={point => { const record = pipeline.recent.find(a => a.content_point_id === point.id); if (record) { setAssessmentId(record.id); setPanel("activity"); } }} /><Accordion type="single" collapsible><AccordionItem value="syllabus"><AccordionTrigger>Official Mathematics syllabus</AccordionTrigger><AccordionContent><StudioSyllabus commission={commission} onChange={setCommission}/></AccordionContent></AccordionItem></Accordion></>}
            {panel === "activity" && <><StudioTelemetry pipeline={pipeline}/><StudioAutonomy pipeline={pipeline} view="generate" onInspect={id => { setAssessmentId(id); setStage(2); }} onPoint={() => setPanel("coverage")}/>{assessmentId && <StudioAssessmentInspector id={assessmentId} stage={2} onClose={() => setAssessmentId("")}/>}</>}
            {panel === "preview" && selected && <><QuestionContent question={selected} /><Textarea aria-label="Student preview answer" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Student response" className="min-h-36" /></>}
            {panel === "editor" && selected && <div>                  <Accordion type="single" collapsible><AccordionItem value="exam-review"><AccordionTrigger>Exam settings & quality review</AccordionTrigger><AccordionContent><div className="mt-4 space-y-5">{subject === "Mathematics" && <CommissionFields value={commission} onChange={setCommission}/>}<AuthoringStepper stage={stage} onChange={next => { setStage(next); if (next === 2) setStudioTab("question"); }} /><ExamAuthoring key={selected.id} question={selected} stage={stage} commission={commission} onPatch={patchQuestion} /></div></AccordionContent></AccordionItem></Accordion>
                  <Tabs value={stage === 2 ? studioTab : stage === 3 ? "marking" : "none"} onValueChange={setStudioTab} className="mt-5 space-y-4">
                    {stage === 2 && <TabsList className="grid h-auto w-full grid-cols-3 sm:grid-cols-5">
                      <TabsTrigger value="preview">Preview</TabsTrigger>
                      <TabsTrigger value="question">Question</TabsTrigger>
                      <TabsTrigger value="answer">Answer</TabsTrigger>
                      <TabsTrigger value="marking">Marking</TabsTrigger>
                      <TabsTrigger value="visual">Visual</TabsTrigger>
                    </TabsList>}

                    <TabsContent value="preview">
                      <PracticePreview key={selected.id}
                        question={selected}
                        displayText={displayQuestionText}
                        answer={answer}
                        setAnswer={setAnswer}
                      />
                    </TabsContent>

                    <TabsContent value="question">
                      <div className="space-y-4">
                        <Field
                          label="Question title"
                          value={selected.question_title || ""}
                          onSave={(value) => patchQuestion({ question_title: value })}
                        />

                        <Area
                          label="Stem / scenario"
                          value={selected.question_stem || ""}
                          onSave={(value) => patchQuestion({ question_stem: replaceBelowWithAbove(value) })}
                          placeholder="Example: The diagram above shows..."
                        />

                        <Area
                          label="Fallback combined question text"
                          value={selected.question_text || ""}
                          onSave={(value) => patchQuestion({ question_text: replaceBelowWithAbove(value) })}
                          placeholder="This can contain combined stem + parts for fallback..."
                        />

                        {ensureArray(selected.question_parts).length > 0 && (
                          <StemPartsEditor
                            parts={ensureArray(selected.question_parts) as QuestionPart[]}
                            onUpdate={updatePart}
                          />
                        )}


                        <Area
                          label="Student instructions"
                          value={selected.student_instructions || ""}
                          onSave={(value) => patchQuestion({ student_instructions: value })}
                        />

                        <div className="grid gap-3 md:grid-cols-4">
                          <Field
                            label="Type"
                            value={selected.question_type || ""}
                            onSave={(value) => patchQuestion({ question_type: value })}
                          />

                          <Field
                            label="Difficulty"
                            value={selected.difficulty || ""}
                            onSave={(value) => patchQuestion({ difficulty: value })}
                          />

                          <Field
                            label="Marks"
                            value={String(selected.marks || 1)}
                            onSave={(value) => patchQuestion({ marks: Number(value || 1) })}
                          />

                          <Field
                            label="Minutes"
                            value={String(selected.time_limit_minutes || 1)}
                            onSave={(value) =>
                              patchQuestion({
                                time_limit_minutes: Number(value || 1),
                              })
                            }
                          />
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                          <Field
                            label="Command word"
                            value={selected.command_word || ""}
                            onSave={(value) => patchQuestion({ command_word: value })}
                          />

                          <Field
                            label="Assessment objective"
                            value={selected.assessment_objective || ""}
                            onSave={(value) => patchQuestion({ assessment_objective: value })}
                          />
                        </div>

                        <Area
                          label="Syllabus content"
                          value={selected.syllabus_content || ""}
                          onSave={(value) => patchQuestion({ syllabus_content: value })}
                        />

                        <Area
                          label="Syllabus skill"
                          value={selected.syllabus_skill || ""}
                          onSave={(value) => patchQuestion({ syllabus_skill: value })}
                        />

                        <Area
                          label="Context"
                          value={selected.context || ""}
                          onSave={(value) => patchQuestion({ context: replaceBelowWithAbove(value) })}
                        />
                      </div>
                    </TabsContent>

                    <TabsContent value="answer">
                      <PracticePreview key={selected.id}
                        question={selected}
                        displayText={displayQuestionText}
                        answer={answer}
                        setAnswer={setAnswer}
                      />
                    </TabsContent>

                    <TabsContent value="marking">
                      <div className="space-y-4">
                        <Area
                          label="Model answer"
                          value={selected.model_answer || ""}
                          onSave={(value) => patchQuestion({ model_answer: value })}
                        />

<Accordion type="single" collapsible><AccordionItem value="checking"><AccordionTrigger>Advanced checking rules</AccordionTrigger><AccordionContent><div className="mt-4 space-y-4">
                        <Area
                          label="Accepted keywords JSON"
                          value={toJsonText(selected.accepted_keywords || [])}
                          onSave={(value) =>
                            patchQuestion({
                              accepted_keywords: parseJsonText(value, []),
                            })
                          }
                        />

                        <Area
                          label="Rejected phrases JSON"
                          value={toJsonText(selected.rejected_phrases || [])}
                          onSave={(value) =>
                            patchQuestion({
                              rejected_phrases: parseJsonText(value, []),
                            })
                          }
                        />

                        <Area
                          label="Common mistakes JSON"
                          value={toJsonText(selected.common_mistakes || [])}
                          onSave={(value) =>
                            patchQuestion({
                              common_mistakes: parseJsonText(value, []),
                            })
                          }
                        />

                        <Area
                          label="Say this, not that JSON"
                          value={toJsonText(selected.say_this_not_that || [])}
                          onSave={(value) =>
                            patchQuestion({
                              say_this_not_that: parseJsonText(value, []),
                            })
                          }
                        />

                        <Area
                          label="Answer checking rules JSON"
                          value={toJsonText(selected.answer_checking_rules || [])}
                          onSave={(value) =>
                            patchQuestion({
                              answer_checking_rules: parseJsonText(value, []),
                            })
                          }
                        />

                        <Area
                          label="Explanation after marking"
                          value={selected.explanation || ""}
                          onSave={(value) => patchQuestion({ explanation: value })}
                        />
                        </div></AccordionContent></AccordionItem></Accordion>
                      </div>
                    </TabsContent>

                    <TabsContent value="visual">
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                          <Badge variant={selected.diagram_required ? "default" : "outline"}>
                            diagram required: {selected.diagram_required ? "yes" : "no"}
                          </Badge>
                          <Badge variant={(selected.image_url || selected.visual_image_url) ? "default" : "outline"}>
                            image attached: {(selected.image_url || selected.visual_image_url) ? "yes" : "no"}
                          </Badge>
                          <Badge variant="outline">type: {selected.diagram_type || selected.visual_type || "none"}</Badge>
                        </div>

                        {/* Diagram type dropdown */}
                        <div className="space-y-1">
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Diagram needed
                          </label>
                          <Select
                            value={selected.diagram_type || "none"}
                            onValueChange={(value) => {
                              const required = value !== "none";
                              const prompt = buildDiagramPrompt(value, selected.subtopic, selected.topic, selected.subject);
                              const alt = selected.image_alt_text || suggestAltText(value, selected.subtopic, selected.subject);
                              patchQuestion({
                                diagram_type: value,
                                diagram_required: required,
                                diagram_prompt: prompt,
                                visual_type: value,
                                visual_prompt: prompt,
                                visual_title: [...BIOLOGY_DIAGRAM_TYPES, ...MATHS_DIAGRAM_TYPES].find((d) => d.value === value)?.label || value,
                                image_alt_text: alt,
                              });
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Choose a Mathematics or Biology diagram" />
                            </SelectTrigger>
                            <SelectContent className="max-h-[60vh]">
                              {[BIOLOGY_DIAGRAM_TYPES[0], ...MATHS_DIAGRAM_TYPES, ...BIOLOGY_DIAGRAM_TYPES.slice(1)].filter((d): d is { value: string; label: string; structures: string } => Boolean(d)).map((d) => (
                                <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Auto-generated prompt */}
                        <Area
                          label="Diagram prompt (auto-generated — edit if needed)"
                          value={selected.diagram_prompt || selected.visual_prompt || ""}
                          onSave={(value) => patchQuestion({ diagram_prompt: value, visual_prompt: value })}
                          placeholder="Choose a diagram type above to auto-generate this prompt."
                        />

                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            onClick={async () => {
                              const text = selected.diagram_prompt || selected.visual_prompt || "";
                              if (!text) { toast({ title: "No prompt yet", description: "Pick a diagram type first." }); return; }
                              await navigator.clipboard.writeText(text);
                              toast({ title: "Copied", description: "Paste into ChatGPT to generate the diagram image." });
                            }}
                          >
                            <Copy className="mr-2 h-4 w-4" />
                            Copy ChatGPT image prompt
                          </Button>

                          <label className="inline-flex">
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/jpg,image/webp"
                              className="hidden"
                              id={`upload-${selected.id}`}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (file.size > 5 * 1024 * 1024) {
                                  toast({ title: "Too large", description: "Max 5MB image.", variant: "destructive" });
                                  return;
                                }
                                const ext = file.name.split(".").pop() || "png";
                                const path = `${selected.subject}/${selected.topic}/${selected.id}-${Date.now()}.${ext}`
                                  .replace(/\s+/g, "-").toLowerCase();
                                const { error: upErr } = await supabase.storage
                                  .from("question-images").upload(path, file, { upsert: true, contentType: file.type });
                                if (upErr) {
                                  toast({ title: "Upload failed", description: upErr.message, variant: "destructive" });
                                  return;
                                }
                                const { data: pub } = supabase.storage.from("question-images").getPublicUrl(path);
                                const url = pub.publicUrl;
                                await patchQuestion({
                                  image_url: url,
                                  visual_image_url: url,
                                  visual_ready: true,
                                  image_alt_text: selected.image_alt_text
                                    || suggestAltText(selected.diagram_type || "custom", selected.subtopic, selected.subject),
                                });
                                toast({ title: "Image attached", description: "Diagram saved to this question." });
                                (e.target as HTMLInputElement).value = "";
                              }}
                            />
                            <Button variant="outline" type="button" onClick={() => document.getElementById(`upload-${selected.id}`)?.click()}>
                              <ImageIcon className="mr-2 h-4 w-4" />
                              {(selected.image_url || selected.visual_image_url) ? "Replace image" : "Upload ChatGPT image"}
                            </Button>
                          </label>

                          {(selected.image_url || selected.visual_image_url) && (
                            <Button
                              variant="ghost"
                              onClick={() => patchQuestion({ image_url: "", visual_image_url: "", visual_ready: false })}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Remove image
                            </Button>
                          )}
                        </div>

                        <Field
                          label="Image alt text (required when image is attached)"
                          value={selected.image_alt_text || ""}
                          onSave={(value) => patchQuestion({ image_alt_text: value })}
                        />

                        {(selected.image_url || selected.visual_image_url) ? (
                          <div className="rounded-2xl border bg-muted/30 p-3">
                            <img
                              src={selected.image_url || selected.visual_image_url}
                              alt={selected.image_alt_text || selected.visual_title || "Question diagram"}
                              className="max-h-[420px] w-full rounded-xl object-contain bg-card"
                            />
                          </div>
                        ) : selected.diagram_required ? (
                          <div className="rounded-2xl border border-dashed border-stat-amber/40 bg-stat-amber/5 p-4 text-sm text-foreground">
                            ⚠️ Diagram prompt ready. Generate the image in ChatGPT and upload it before publishing.
                          </div>
                        ) : null}
                      </div>
                    </TabsContent>
                  </Tabs>

<div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => updateStatus("draft")}>Move to draft</Button><Button variant="destructive" onClick={async () => { await deleteQuestion(); setPanel(""); }}><Trash2 className="h-4 w-4 mr-1.5" />Delete</Button></div></div>}
          </DialogContent>
        </Dialog>
      </div>
    </LivingLayout>
  );
};

function QuestionContent({ question }: { question: ZscribeQuestion }) {
  const parts = ensureArray(question.question_parts) as QuestionPart[];
  return <div className="space-y-5">
    <StudentText className="text-sm text-muted-foreground">{question.student_instructions}</StudentText>
    <StudentText>{question.question_stem || (!parts.length ? getDisplayQuestionText(question) : question.question_text)}</StudentText>
    {(question.image_url || question.visual_image_url) && <img src={question.image_url || question.visual_image_url} alt={question.image_alt_text || "Question figure"} className="max-h-80 w-full object-contain rounded-lg" />}
    {question.diagram_required && !(question.image_url || question.visual_image_url) && <p className="text-xs text-muted-foreground">Figure not attached yet.</p>}
    {parts.map((part, index) => <div key={index} className="flex items-start gap-3 border-t border-border/50 pt-4"><span className="text-sm font-semibold">({part.label || String.fromCharCode(97 + index)})</span><StudentText className="min-w-0 flex-1">{part.question_text}</StudentText><span className="shrink-0 text-sm text-muted-foreground">[{part.marks ?? 0}]</span></div>)}
  </div>;
}
function QuestionMarkScheme({ question }: { question: ZscribeQuestion }) {
  const renderPoints = (points: unknown[]) => points.map((point, index) => {
    const entry = typeof point === "object" && point !== null ? point as Record<string, unknown> : null;
    const text = typeof point === "string" ? point : entry ? String(entry.point ?? entry.description ?? entry.text ?? entry.criterion ?? entry.answer ?? "") : "";
    return text ? <div key={index} className="flex gap-3"><span className="text-sm text-muted-foreground">{index + 1}.</span><StudentText className="min-w-0 flex-1 text-sm">{text}</StudentText>{entry?.marks != null && <span className="text-xs text-muted-foreground">[{String(entry.marks)}]</span>}</div> : null;
  });
  return <div className="space-y-4"><StudentText>{question.model_answer}</StudentText>{renderPoints(ensureArray(question.marking_points))}{(ensureArray(question.question_parts) as QuestionPart[]).map((part, index) => <section key={index} className="space-y-3"><h3 className="text-sm font-semibold">Part {part.label || String.fromCharCode(97 + index)}</h3><StudentText>{part.model_answer}</StudentText>{renderPoints(ensureArray(part.marking_points))}</section>)}{!question.model_answer && !ensureArray(question.marking_points).length && !ensureArray(question.question_parts).length && <p className="text-sm text-muted-foreground">No mark scheme saved yet.</p>}</div>;
}

function StemPartsEditor({
  parts,
  onUpdate,
}: {
  parts: QuestionPart[];
  onUpdate: (index: number, patch: Partial<QuestionPart>) => void;
}) {
  return (
    <div className="space-y-4 rounded-2xl border bg-muted/30 p-4">
      <h3 className="font-bold">Stem question parts</h3>

      {parts.map((part, index) => (
        <div key={index} className="space-y-3 rounded-xl border bg-background p-3">
          <div className="grid gap-3 md:grid-cols-3">
            <Field
              label="Part label"
              value={part.label || String.fromCharCode(65 + index)}
              onSave={(value) => onUpdate(index, { label: value })}
            />

            <Field
              label="Part marks"
              value={String(part.marks || 1)}
              onSave={(value) => onUpdate(index, { marks: Number(value || 1) })}
            />

            <Field
              label="Command word"
              value={part.command_word || ""}
              onSave={(value) => onUpdate(index, { command_word: value })}
            />
          </div>

          <Area
            label={`Part ${part.label || String.fromCharCode(65 + index)} question text`}
            value={part.question_text || ""}
            onSave={(value) => onUpdate(index, { question_text: replaceBelowWithAbove(value) })}
          />

          <Area
            label={`Part ${part.label || String.fromCharCode(65 + index)} model answer`}
            value={part.model_answer || ""}
            onSave={(value) => onUpdate(index, { model_answer: value })}
          />

          <Area
            label={`Part ${part.label || String.fromCharCode(65 + index)} marking points JSON`}
            value={toJsonText(part.marking_points || [])}
            onSave={(value) => onUpdate(index, { marking_points: parseJsonText(value, []) })}
          />

          <Area
            label={`Part ${part.label || String.fromCharCode(65 + index)} answer checking rules JSON`}
            value={toJsonText(part.answer_checking_rules || [])}
            onSave={(value) =>
              onUpdate(index, {
                answer_checking_rules: parseJsonText(value, []),
              })
            }
          />
        </div>
      ))}
    </div>
  );
}

function PracticePreview({ question, displayText, answer, setAnswer }: { question: ZscribeQuestion; displayText: string; answer: string; setAnswer: (value: string) => void }) {
  return <div className="space-y-5 rounded-lg border bg-background p-5">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{question.question_title || "Question"}</h3><Badge variant="outline">{question.marks || 1} marks</Badge></div>
    {question.question_stem && <StudentText>{question.question_stem}</StudentText>}
    {(question.image_url || question.visual_image_url) && <img className="max-h-80 w-full object-contain" src={question.image_url || question.visual_image_url} alt={question.image_alt_text || "Question stimulus"} />}
    {question.diagram_required && !(question.image_url || question.visual_image_url) && <p className="text-sm text-destructive">Required figure not attached</p>}
    <StudentText>{displayText || "Question text not yet supplied."}</StudentText>
    <StudentText className="text-sm text-muted-foreground">{question.student_instructions}</StudentText>
    <Textarea aria-label="Student preview answer" value={answer} onChange={e => setAnswer(e.target.value)} className="min-h-36" placeholder="Student response" />
  </div>;
}

function Field({
  label,
  value,
  onSave,
  placeholder,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
}) {
  const [local, setLocal] = useState(value || "");

  useEffect(() => {
    setLocal(value || "");
  }, [value]);

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground">{label}</label>

      <div className="flex gap-2">
        <Input aria-label={label} value={local} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder} />

        <Button size="sm" onClick={() => onSave(local)}>
          <Save className="mr-1 h-4 w-4" />
          Save
        </Button>
      </div>
    </div>
  );
}

function Area({
  label,
  value,
  onSave,
  placeholder,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
}) {
  const [local, setLocal] = useState(value || "");

  useEffect(() => {
    setLocal(value || "");
  }, [value]);

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground">{label}</label>

      <Textarea
        aria-label={label}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={placeholder}
        className="min-h-28 text-sm"
      />

      <Button size="sm" onClick={() => onSave(local)}>
        <Save className="mr-1 h-4 w-4" />
        Save
      </Button>
    </div>
  );
}

export default QuestionsStudio;
