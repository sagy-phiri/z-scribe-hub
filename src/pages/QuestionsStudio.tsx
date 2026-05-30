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

function buildDiagramPrompt(diagramType: string, subtopic: string, topic: string): string {
  const meta = BIOLOGY_DIAGRAM_TYPES.find((d) => d.value === diagramType);
  if (!meta || diagramType === "none") return "";
  if (diagramType === "custom") {
    return `Create a clean black-and-white LGCSE Biology exam diagram for the subtopic "${subtopic}" (${topic}). Describe exactly which structures must be visible. Leave label lines blank for learners to complete. Do not include answers on the image. Use simple clear lines, no shading unless needed, no decorative background.`;
  }
  return `Create a clean black-and-white LGCSE Biology exam diagram of ${meta.label.toLowerCase()} for the subtopic "${subtopic}" (${topic}). The diagram must clearly show: ${meta.structures}. Draw label lines pointing to each structure but leave them blank for learners to complete. Do not include answers, callouts, or watermarks on the image. Use simple clear lines, minimal shading, white background, no decorative elements.`;
}

function suggestAltText(diagramType: string, subtopic: string): string {
  const meta = BIOLOGY_DIAGRAM_TYPES.find((d) => d.value === diagramType);
  if (!meta || diagramType === "none") return "";
  return `Unlabelled LGCSE Biology diagram of ${meta.label.toLowerCase()} for ${subtopic}`;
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

const SUBJECTS: Record<string, Record<string, string[]>> = {
  Biology: {
    "Classification & Diversity": [
      "Characteristics of Living Organisms",
      "Binomial Naming System",
      "Vertebrate Classification",
      "Invertebrate Classification",
      "Dichotomous Keys",
    ],
    "Cell Structure & Organisation": [
      "Animal & Plant Cells",
      "Cell Diagrams",
      "Cell Membrane, Nucleus & Cytoplasm",
      "Cell Wall, Chloroplasts & Vacuole",
      "Specialised Cells",
      "Tissues, Organs & Organ Systems",
      "Magnification Calculations",
    ],
    "Movement In & Out of Cells": ["Diffusion", "Osmosis", "Active Transport", "Water Potential"],
    Enzymes: [
      "Catalysts & Biological Catalysts",
      "Lock & Key Hypothesis",
      "Effect of Temperature on Enzymes",
      "Effect of pH on Enzymes",
      "Uses of Enzymes",
    ],
    "Excretion in Humans": ["Excretion", "Kidney Structure", "Kidney Function", "Dialysis", "Kidney Transplants"],
  },
  Chemistry: {
    "Rates of Reaction": [
      "Effect of Temperature",
      "Effect of Concentration",
      "Effect of Surface Area",
      "Catalysts",
      "Collision Theory",
    ],
    "Atomic Structure": [
      "Atoms, Elements & Compounds",
      "Atomic Number & Mass Number",
      "Isotopes",
      "Electronic Configuration",
      "Periodic Table Structure",
    ],
  },
  Physics: {
    Mechanics: [
      "Speed, Velocity & Acceleration",
      "Motion Graphs",
      "Forces & Newton's Laws",
      "Mass & Weight",
      "Density",
      "Moments",
    ],
  },
  Mathematics: {
    Algebra: [
      "Algebraic Expressions",
      "Equations",
      "Inequalities",
      "Sequences",
      "Simultaneous Equations",
      "Quadratic Equations",
    ],
  },
};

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

  const [subject, setSubject] = useState("Biology");
  const [topic, setTopic] = useState("Enzymes");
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

  const patchQuestion = async (patch: Partial<ZscribeQuestion>) => {
    if (!selected?.id) return;

    const next = {
      ...selected,
      ...patch,
      updated_at: new Date().toISOString(),
    };

    setQuestions((prev) => prev.map((q) => (q.id === selected.id ? (next as ZscribeQuestion) : q)));

    const { error } = await supabase.from("zscribe_questions").update(patch).eq("id", selected.id);

    if (error) {
      toast({
        title: "Save failed",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Saved",
      description: "Question updated.",
    });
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
      await patchQuestion({ status, published_at: new Date().toISOString() } as any);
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
        marks: 1,
        time_limit_minutes: 1,
        assessment_objective: "AO1 knowledge",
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
      <div className="mx-auto max-w-6xl space-y-6 px-3 pb-20 md:px-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold md:text-3xl">
              <HelpCircle className="h-6 w-6 text-primary" />
              Questions Studio
            </h1>
            <p className="text-sm text-muted-foreground">
              Create exam-style questions, stem parts, visual prompts, marking schemes, and previews.
            </p>
          </div>

          <Button variant="outline" asChild>
            <Link to="/admin/summary-studio">Summary Studio</Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Select content</CardTitle>
          </CardHeader>

          <CardContent className="grid gap-3 md:grid-cols-3">
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger>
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
              <SelectTrigger>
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
              <SelectTrigger>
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

        <Card>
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
        </Card>

        {isSuperAdmin && (
          <Card className="border-primary/30 bg-primary/5">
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
          </Card>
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
          <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="text-base">Questions</CardTitle>
              </CardHeader>

              <CardContent className="max-h-[580px] space-y-3 overflow-y-auto">
                {questions.map((q, index) => {
                  const active = q.id === selected?.id;
                  const text = getDisplayQuestionText(q);

                  return (
                    <button
                      key={q.id}
                      onClick={() => {
                        setSelectedId(q.id);
                        setAnswer("");
                      }}
                      className={`w-full rounded-2xl border p-3 text-left transition ${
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
                    </button>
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

                <CardContent>
                  <Tabs defaultValue="preview" className="space-y-4">
                    <TabsList className="grid w-full grid-cols-5">
                      <TabsTrigger value="preview">Preview</TabsTrigger>
                      <TabsTrigger value="question">Question</TabsTrigger>
                      <TabsTrigger value="answer">Answer</TabsTrigger>
                      <TabsTrigger value="marking">Marking</TabsTrigger>
                      <TabsTrigger value="visual">Visual</TabsTrigger>
                    </TabsList>

                    <TabsContent value="preview">
                      <PracticePreview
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
                          label="Question parts JSON"
                          value={toJsonText(selected.question_parts || [])}
                          onSave={(value) =>
                            patchQuestion({
                              question_parts: parseJsonText(value, []),
                            })
                          }
                          placeholder='[{"label":"A","question_text":"...","marks":2}]'
                        />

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
                      <PracticePreview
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

                        <Area
                          label="Marking points JSON"
                          value={toJsonText(selected.marking_points || [])}
                          onSave={(value) =>
                            patchQuestion({
                              marking_points: parseJsonText(value, []),
                            })
                          }
                        />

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
                              const prompt = buildDiagramPrompt(value, selected.subtopic, selected.topic);
                              const alt = selected.image_alt_text || suggestAltText(value, selected.subtopic);
                              patchQuestion({
                                diagram_type: value,
                                diagram_required: required,
                                diagram_prompt: prompt,
                                visual_type: value,
                                visual_prompt: prompt,
                                visual_title: BIOLOGY_DIAGRAM_TYPES.find((d) => d.value === value)?.label || value,
                                image_alt_text: alt,
                              });
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Choose a Biology diagram type" />
                            </SelectTrigger>
                            <SelectContent className="max-h-[60vh]">
                              {BIOLOGY_DIAGRAM_TYPES.map((d) => (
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
                                    || suggestAltText(selected.diagram_type || "custom", selected.subtopic),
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
                              className="max-h-[420px] w-full rounded-xl object-contain bg-white"
                            />
                          </div>
                        ) : selected.diagram_required ? (
                          <div className="rounded-2xl border border-dashed border-yellow-500/40 bg-yellow-500/5 p-4 text-sm text-yellow-700 dark:text-yellow-300">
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

function PracticePreview({
  question,
  displayText,
  answer,
  setAnswer,
}: {
  question: ZscribeQuestion;
  displayText: string;
  answer: string;
  setAnswer: (value: string) => void;
}) {
  const [partAnswers, setPartAnswers] = useState<Record<string, string>>({});
  const [currentPartIndex, setCurrentPartIndex] = useState(0);

  const rawParts = ensureArray(question.question_parts) as QuestionPart[];
  const invalidGeneratedPart = rawParts.some((part) => !clean(part.question_text));
  const parts = rawParts.filter((part) => clean(part.question_text));
  const hasParts = parts.length >= 2;
  const totalSteps = hasParts ? parts.length : 1;
  const activePart = hasParts ? parts[currentPartIndex] : null;

  const prettyText = formatMathText(displayText);
  const prettyStem = formatMathText(question.question_stem || "");
  const blockedGeneratedQuestion = isBlockedGeneratedQuestion(question);

  const goPrev = () => {
    setCurrentPartIndex((prev) => Math.max(prev - 1, 0));
  };

  const goNext = () => {
    setCurrentPartIndex((prev) => Math.min(prev + 1, totalSteps - 1));
  };

  const skip = () => {
    goNext();
  };

  const setPartAnswer = (label: string, value: string) => {
    setPartAnswers((prev) => ({
      ...prev,
      [label]: value,
    }));
  };

  return (
    <div
      className="overflow-hidden rounded-3xl border bg-[#090f1d] text-white shadow-2xl touch-pan-y"
      onTouchStart={(e) => {
        const startX = e.touches[0].clientX;

        const onEnd = (endEvent: TouchEvent) => {
          const endX = endEvent.changedTouches[0].clientX;
          const diff = startX - endX;

          if (Math.abs(diff) > 60) {
            if (diff > 0) goNext();
            else goPrev();
          }

          window.removeEventListener("touchend", onEnd);
        };

        window.addEventListener("touchend", onEnd);
      }}
    >
      <div className="border-b border-white/10 p-4 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
              <FileQuestion className="h-6 w-6" />
            </div>

            <div>
              <h2 className="text-xl font-bold md:text-2xl">{question.subtopic}</h2>
              <p className="text-sm text-slate-400">Focus Mode • Practice</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <RefreshCw className="h-4 w-4" />
            Reset
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-5 font-bold">
          <span className="text-emerald-400">⚡ 0 XP</span>
          <span className="text-orange-400">🔥 0 streak</span>
          <span className="text-slate-400">
            {hasParts ? `${currentPartIndex + 1}/${parts.length} parts` : "0/0 correct"}
          </span>
        </div>

        <div className="mt-4 h-2 rounded-full bg-slate-800">
          <div
            className="h-2 rounded-full bg-emerald-400 transition-all"
            style={{
              width: hasParts ? `${((currentPartIndex + 1) / parts.length) * 100}%` : "0%",
            }}
          />
        </div>
      </div>

      <div className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge className="bg-emerald-500/20 text-emerald-300">{question.question_title || "Question"}</Badge>

          <div className="flex gap-2">
            <Badge className="bg-emerald-500/20 text-emerald-300">{question.difficulty || "medium"}</Badge>

            <Badge className="bg-violet-500/20 text-violet-300">{question.marks || 1} marks</Badge>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-400/20 bg-blue-500/10 px-4 py-3 text-sm font-semibold text-blue-200">
          📄 {question.syllabus_content || `${question.subject} • ${question.topic}`}
        </div>

        {question.visual_image_url && (
          <div className="rounded-2xl border border-white/10 bg-white p-2">
            <img
              src={question.visual_image_url}
              alt={question.visual_title || "Question visual"}
              className="max-h-[420px] w-full rounded-xl object-contain"
            />
          </div>
        )}

        {!question.visual_image_url && question.diagram_required && (
          <div className="rounded-2xl border border-dashed border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            Visual needed: {question.visual_title || question.visual_type || "diagram"}
          </div>
        )}

        {prettyStem && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-slate-300">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Stem</p>
            <p className="whitespace-pre-wrap">{prettyStem}</p>
          </div>
        )}

        {invalidGeneratedPart && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive">
            Invalid generated part — edit or regenerate.
          </div>
        )}

        {blockedGeneratedQuestion && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive">
            Invalid generated question — edit or regenerate.
          </div>
        )}

        {blockedGeneratedQuestion ? null : hasParts ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <Badge className="bg-emerald-500/20 text-emerald-300">
                  Part {activePart?.label || String.fromCharCode(65 + currentPartIndex)}
                </Badge>

                <Badge className="bg-violet-500/20 text-violet-300">{activePart?.marks || 1} marks</Badge>
              </div>

              <p className={`whitespace-pre-wrap font-bold ${getQuestionTextClass(activePart?.question_text || "")}`}>
                {formatMathText(activePart?.question_text || "Invalid generated part — edit or regenerate.")}
              </p>
            </div>

            <Textarea
              value={partAnswers[activePart?.label || String(currentPartIndex)] || ""}
              onChange={(e) => setPartAnswer(activePart?.label || String(currentPartIndex), e.target.value)}
              placeholder={`Type your answer for part ${activePart?.label || ""}...`}
              className="min-h-36 border-white/10 bg-black/30 text-white placeholder:text-slate-500"
              style={{
                minHeight: `${Math.max(Number(activePart?.marks || 2) + 3, 4) * 28}px`,
              }}
            />

            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="outline"
                onClick={goPrev}
                disabled={currentPartIndex === 0}
                className="border-white/10 bg-white/5 text-white hover:bg-white/10"
              >
                ← Prev
              </Button>

              <Button
                variant="outline"
                onClick={skip}
                disabled={currentPartIndex === totalSteps - 1}
                className="border-white/10 bg-white/5 text-white hover:bg-white/10"
              >
                Skip
              </Button>

              <Button
                onClick={goNext}
                disabled={currentPartIndex === totalSteps - 1}
                className="bg-emerald-500 hover:bg-emerald-600"
              >
                Next →
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5">
              {prettyText ? (
                <p className={`whitespace-pre-wrap font-bold ${getQuestionTextClass(prettyText)}`}>{prettyText}</p>
              ) : (
                <p className="font-bold text-slate-300">No question text yet.</p>
              )}
            </div>

            {question.student_instructions && <p className="text-sm text-slate-400">{question.student_instructions}</p>}

            <Textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={question.answer_space_placeholder || "Type your answer..."}
              className="min-h-36 border-white/10 bg-black/30 text-white placeholder:text-slate-500"
              style={{
                minHeight: `${Math.max(Number(question.answer_space_lines || 4), 4) * 28}px`,
              }}
            />

            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" disabled className="border-white/10 bg-white/5 text-white">
                ← Prev
              </Button>

              <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10">
                Skip
              </Button>

              <Button className="bg-emerald-500 hover:bg-emerald-600" disabled={!answer.trim()}>
                Next →
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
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
        <Input value={local} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder} />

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
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={placeholder}
        className="min-h-28 font-mono text-sm"
      />

      <Button size="sm" onClick={() => onSave(local)}>
        <Save className="mr-1 h-4 w-4" />
        Save
      </Button>
    </div>
  );
}

export default QuestionsStudio;
