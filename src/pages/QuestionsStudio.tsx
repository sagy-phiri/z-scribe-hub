import { useEffect, useMemo, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  FileQuestion,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  Shield,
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
  const [studioView, setStudioView] = useState("generate");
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
      <div className="exam-studio mx-auto min-h-screen max-w-6xl space-y-6 pt-6 pb-20">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold md:text-3xl">
              <HelpCircle className="h-6 w-6 text-primary" />
              Questions Studio
            </h1>
            <p className="text-sm text-muted-foreground">
              Questions, syllabus coverage and review
            </p>
          </div>

          <Button variant="outline" asChild>
            <Link to="/admin/summary-studio">Summary Studio</Link>
          </Button>
        </div>

        <Tabs value={studioView} onValueChange={setStudioView} className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="generate">Generate</TabsTrigger>
            <TabsTrigger value="coverage">Coverage</TabsTrigger>
            <TabsTrigger value="library">Question library</TabsTrigger>
          </TabsList>
          <TabsContent value="generate" className="space-y-6">
            <StudioAutonomy pipeline={pipeline} view="generate" onInspect={id => { setAssessmentId(id); setStage(2); }} onPoint={() => setStudioView("coverage")} />
            <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-medium text-muted-foreground">Prompt & response</summary><div className="mt-4"><StudioTelemetry pipeline={pipeline} /></div></details>
            {assessmentId && <div className="space-y-4"><StudioAssessmentInspector id={assessmentId} stage={stage} onClose={() => setAssessmentId("")} /><details><summary className="cursor-pointer text-sm font-medium">Authoring audit</summary><div className="mt-4"><AuthoringStepper stage={stage} onChange={setStage} /></div></details></div>}
          </TabsContent>
          <TabsContent value="coverage" className="space-y-6">
            <StudioAutonomy pipeline={pipeline} view="coverage" onInspect={id => { setAssessmentId(id); setStage(2); setStudioView("generate"); }} onPoint={point => { const record = pipeline.recent.find(a => a.content_point_id === point.id); if (record) { setAssessmentId(record.id); setStage(2); setStudioView("generate"); } }} />
            <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Official Mathematics syllabus</summary><div className="mt-4"><StudioSyllabus commission={commission} onChange={setCommission}/></div></details>
          </TabsContent>
          <TabsContent value="library" className="min-w-0 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Find questions</CardTitle>
          </CardHeader>

          <CardContent className="grid gap-3 md:grid-cols-3">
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

        <details><summary className="cursor-pointer text-sm font-semibold">Create a question</summary><Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Generate questions</CardTitle>
          </CardHeader>

          <CardContent className="grid gap-3 md:grid-cols-4">
            <Input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />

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
          </CardContent>
        </Card></details>

        {isSuperAdmin && (
          <details><summary className="cursor-pointer text-sm text-muted-foreground">Generation provenance & diagnostics</summary><Card className="border-primary/30 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-4 w-4 text-primary" />
                Super-admin debug
              </CardTitle>
            </CardHeader>

            <CardContent className="grid gap-2 text-sm md:grid-cols-3">
              <p>requested: {debug.requested ?? ""}</p>
              <p>returned: {debug.returned ?? ""}</p>
              <p>generated: {debug.generated ?? ""}</p>
              <p>rejected: {debug.rejected ?? ""}</p>
              <p>loaded in UI: {debug.loadedInUI ?? 0}</p>
              <p>provider: {debug.provider ?? ""}</p>
              <p>model: {debug.model ?? ""}</p>
              <p>fallback used: {debug.fallbackUsed ? "yes" : "no"}</p>
              <p>bad rows blocked: {debug.badRowsBlocked ? "yes" : "no"}</p>
              <p>
                selected: {subject} › {topic} › {subtopic}
              </p>
              <p className="md:col-span-3">
                backend: {debug.backendSubject ?? ""} › {debug.backendTopic ?? ""} › {debug.backendSubtopic ?? ""}
              </p>
              {ensureArray(debug.failedQualityReasons).length > 0 && (
                <div className="md:col-span-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  <p className="mb-1 font-bold">Failed quality reasons</p>
                  <pre className="whitespace-pre-wrap">{JSON.stringify(debug.failedQualityReasons, null, 2)}</pre>
                </div>
              )}
            </CardContent>
          </Card></details>
        )}

        {busy ? (
          <Card>
            <CardContent className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <h2 className="text-xl font-bold">Generating questions...</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Z-Scribe is creating questions, marking data, stem parts, and visual prompts.
              </p>
            </CardContent>
          </Card>
        ) : questions.length === 0 ? (
          <Card>
            <CardContent className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
              <FileQuestion className="h-12 w-12 text-muted-foreground" />
              <h2 className="text-xl font-bold">No questions yet</h2>
              <p className="text-muted-foreground">Generate questions or add one manually.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[190px_minmax(0,1fr)]">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="text-base">Questions</CardTitle>
              </CardHeader>

              <CardContent className="max-h-[580px] space-y-3 overflow-y-auto">
                {questions.map((q, index) => {
                  const active = q.id === selected?.id;
                  const text = getDisplayQuestionText(q);

                  return (
                    <Button variant="ghost"
                      key={q.id}
                      onClick={() => {
                        setSelectedId(q.id);
                        setAnswer("");
                      }}
                      className={`h-auto w-full whitespace-normal rounded-lg border p-3 text-left transition block ${
                        active ? "border-primary bg-primary/10" : "border-border hover:bg-muted"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold">
                          Q{index + 1}. {q.question_title || `Question ${index + 1}`}
                        </p>

                        {q.diagram_required && (
                          <Badge variant="secondary" className="gap-1">
                            <ImageIcon className="h-3 w-3" />
                            image
                          </Badge>
                        )}
                      </div>

                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {text || "No question text yet"}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant="outline">{q.marks || 1} marks</Badge>
                        <Badge variant="outline">{q.status || "needs_review"}</Badge>

                        {ensureArray(q.question_parts).length > 0 && <Badge variant="outline">stem + parts</Badge>}
                      </div>
                    </Button>
                  );
                })}
              </CardContent>
            </Card>

            {selected && (
              <Card>
                <CardHeader>
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <CardTitle className="text-base">{selected.question_title || "Question"}</CardTitle>

                    {missing.length > 0 && (
                      <Badge variant="destructive">
                        Missing: {missing.slice(0, 3).join(", ")}
                        {missing.length > 3 ? "..." : ""}
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="min-w-0">
                  <details className="mb-5 border-b pb-4"><summary className="cursor-pointer text-sm font-medium">Exam settings & quality review</summary><div className="mt-4 space-y-5">{subject === "Mathematics" && <CommissionFields value={commission} onChange={setCommission}/>}<AuthoringStepper stage={stage} onChange={next => { setStage(next); if (next === 2) setStudioTab("question"); }} /><ExamAuthoring key={selected.id} question={selected} stage={stage} commission={commission} onPatch={patchQuestion} /></div></details>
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

<details><summary className="cursor-pointer text-sm text-muted-foreground">Legacy marking data & advanced checking rules</summary><div className="mt-4 space-y-4">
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
                        </div></details>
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

                  <div className="mt-6 grid gap-3 md:grid-cols-4">
                    <Button variant="outline" onClick={() => updateStatus("approved")}>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Approve
                    </Button>

                    <Button onClick={() => updateStatus("published")}>
                      <Send className="mr-2 h-4 w-4" />
                      Publish
                    </Button>

                    <Button variant="outline" onClick={() => updateStatus("draft")}>
                      <XCircle className="mr-2 h-4 w-4" />
                      Draft
                    </Button>

                    <Button variant="destructive" onClick={deleteQuestion}>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
          </TabsContent>
        </Tabs>
      </div>
    </LivingLayout>
  );
};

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
