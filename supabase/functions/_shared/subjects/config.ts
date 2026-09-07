/// <reference lib="deno.ns" />

/**
 * Subject configuration layer.
 *
 * The autonomous worker is subject-agnostic: it never contains subject rules.
 * It loads a SubjectConfig here by subject key. Adding a new subject means
 * adding an entry below (or falling back to DEFAULT_CONFIG) — never editing
 * the worker.
 */

export interface SubjectConfig {
  key: string;
  name: string;
  examinerRole: string;
  assessmentObjectives: string[];
  commandWords: string[];
  questionTypes: string[];
  markRange: [number, number];
  /** Extra authoring rules injected into the generation prompt. */
  rules: string[];
  /** Terms/notation the subject expects. */
  terminology: string[];
  requiresCalculations: boolean;
  requiresUnits: boolean;
  allowDiagrams: boolean;
  allowGraphs: boolean;
  practicalSkills: string[];
  commonMisconceptions: string[];
  contexts: string[];
  /** Phrases that mean the model leaked template/meta text for this subject. */
  bannedPhrases: string[];
  /** Deterministic post-checks to run for this subject. */
  deterministicChecks: Array<"arithmetic" | "units" | "numeric_answer" | "equation_format">;
  /** Minimum quality score (0-100) needed to auto-publish. */
  qualityThreshold: number;
}

const SCIENCE_MISCONCEPTIONS = [
  "confusing cause and correlation in data",
  "describing when asked to explain",
  "quoting data without interpreting it",
];

export const DEFAULT_CONFIG: SubjectConfig = {
  key: "general",
  name: "General",
  examinerRole: "senior LGCSE Chief Examiner",
  assessmentObjectives: ["Knowledge and understanding", "Application", "Analysis and evaluation"],
  commandWords: ["state", "identify", "describe", "explain", "compare", "suggest", "calculate", "evaluate"],
  questionTypes: ["short_answer", "structured", "data_response"],
  markRange: [2, 8],
  rules: [
    "The question must read like text printed on a real exam paper.",
    "Anchor the question strictly to the given syllabus content point.",
  ],
  terminology: [],
  requiresCalculations: false,
  requiresUnits: false,
  allowDiagrams: true,
  allowGraphs: true,
  practicalSkills: [],
  commonMisconceptions: SCIENCE_MISCONCEPTIONS,
  contexts: ["a classroom investigation", "an everyday situation", "an exam-style data set"],
  bannedPhrases: [],
  deterministicChecks: ["arithmetic"],
  qualityThreshold: 80,
};

const CONFIGS: Record<string, SubjectConfig> = {
  biology: {
    ...DEFAULT_CONFIG,
    key: "biology",
    name: "Biology",
    examinerRole: "senior LGCSE Biology examiner and marking scheme writer",
    commandWords: ["state", "identify", "name", "describe", "explain", "compare", "suggest", "predict", "calculate"],
    questionTypes: [
      "definition", "recall", "structured", "data_interpretation", "graph_interpretation",
      "labelled_diagram", "practical_investigation", "experimental_evaluation", "unfamiliar_context",
    ],
    markRange: [2, 8],
    rules: [
      "Use accurate biological terminology; never simplify to the point of being wrong.",
      "Where a process is tested, require the sequence or the reason, not just the name.",
      "Practical questions must name a realistic apparatus, variable and control.",
    ],
    terminology: ["enzyme", "diffusion", "osmosis", "respiration", "photosynthesis", "homeostasis"],
    practicalSkills: ["food tests", "microscopy", "using a potometer", "control of variables", "recording results"],
    contexts: [
      "a student investigation", "a school laboratory practical", "a clinic or hospital observation",
      "a farm or crop-yield example", "an ecological survey",
    ],
    bannedPhrases: ["is a biology syllabus area", "application to a biological situation"],
    deterministicChecks: ["arithmetic"],
  },
  chemistry: {
    ...DEFAULT_CONFIG,
    key: "chemistry",
    name: "Chemistry",
    examinerRole: "senior LGCSE Chemistry examiner and marking scheme writer",
    commandWords: ["state", "identify", "describe", "explain", "calculate", "predict", "deduce", "suggest", "balance"],
    questionTypes: [
      "definition", "chemical_equation", "calculation", "periodic_trend", "bonding_structure",
      "reaction_prediction", "experimental_procedure", "observations", "data_interpretation", "practical_investigation",
    ],
    markRange: [2, 8],
    requiresCalculations: true,
    requiresUnits: true,
    rules: [
      "Chemical formulae and equations must be correct and balanced, with state symbols where relevant.",
      "Calculations must state units and use realistic relative atomic masses.",
      "Observations must be genuinely observable (colour change, gas, precipitate), not conclusions.",
    ],
    terminology: ["mole", "relative atomic mass", "ionic bonding", "covalent bonding", "oxidation", "reduction", "electrolysis"],
    practicalSkills: ["titration", "filtration", "testing gases", "measuring rate of reaction", "safe handling"],
    contexts: ["a school laboratory practical", "an industrial process", "a water-treatment example", "an exam-style results table"],
    bannedPhrases: ["is a chemistry syllabus area"],
    deterministicChecks: ["arithmetic", "units", "equation_format"],
  },
  physics: {
    ...DEFAULT_CONFIG,
    key: "physics",
    name: "Physics",
    examinerRole: "senior LGCSE Physics examiner and marking scheme writer",
    commandWords: ["state", "define", "describe", "explain", "calculate", "determine", "plot", "deduce", "suggest"],
    questionTypes: [
      "definition", "calculation", "equation_use", "unit_handling", "graph_interpretation",
      "data_interpretation", "experimental_planning", "practical_analysis", "diagram", "multi_step_reasoning",
    ],
    markRange: [2, 8],
    requiresCalculations: true,
    requiresUnits: true,
    rules: [
      "Every quantity must carry a correct SI unit; final answers must include units.",
      "Calculations must be solvable from the data given — state every value the student needs.",
      "Show the formula, substitution and answer as separate mark points in the mark scheme.",
    ],
    terminology: ["velocity", "acceleration", "resultant force", "potential difference", "resistance", "energy transfer"],
    practicalSkills: ["measuring with instruments", "reducing uncertainty", "plotting a graph", "finding a gradient"],
    contexts: ["a laboratory experiment", "a moving vehicle", "a household circuit", "an exam-style graph"],
    bannedPhrases: ["is a physics syllabus area"],
    deterministicChecks: ["arithmetic", "units", "numeric_answer"],
  },
  mathematics: {
    ...DEFAULT_CONFIG,
    key: "mathematics",
    name: "Mathematics",
    examinerRole: "senior LGCSE Mathematics examiner and marking scheme writer",
    commandWords: ["calculate", "find", "solve", "simplify", "factorise", "show that", "prove", "sketch", "determine"],
    questionTypes: [
      "calculation", "algebra", "equation_solving", "graph", "geometry", "transformation",
      "statistics", "probability", "problem_solving", "multi_step_problem", "reasoning",
    ],
    markRange: [2, 7],
    requiresCalculations: true,
    requiresUnits: false,
    allowGraphs: true,
    rules: [
      "Do NOT use science-style 'describe/explain' prose questions as the main format.",
      "Every question must be solvable from the information given, with exactly one correct answer (or a clearly stated set).",
      "The mark scheme must show the working: method marks then the accuracy mark.",
      "Use clean, realistic numbers; avoid answers that need rounding unless rounding is the skill tested.",
      "State the answer explicitly in the mark scheme so it can be checked.",
    ],
    terminology: ["expression", "equation", "gradient", "intercept", "probability", "mean", "median", "ratio"],
    practicalSkills: [],
    commonMisconceptions: [
      "sign errors when expanding brackets",
      "confusing area and perimeter",
      "treating probability as a count rather than a fraction",
    ],
    contexts: ["a shopping or money problem", "a distance-time problem", "a geometry figure", "a data set"],
    bannedPhrases: ["is a mathematics syllabus area", "is a maths syllabus area"],
    deterministicChecks: ["arithmetic", "numeric_answer"],
  },
};

const ALIASES: Record<string, string> = {
  bio: "biology",
  "biology (lgcse)": "biology",
  chem: "chemistry",
  phys: "physics",
  "physical science": "physics",
  physicalscience: "physics",
  maths: "mathematics",
  math: "mathematics",
  "additional mathematics": "mathematics",
};

export function normalizeSubjectKey(subject: string | null | undefined): string {
  const raw = String(subject ?? "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  return ALIASES[raw] ?? raw;
}

/** Loads the configuration for a subject; unknown subjects get a sane default. */
export function getSubjectConfig(subject: string | null | undefined): SubjectConfig {
  const key = normalizeSubjectKey(subject);
  const found = CONFIGS[key];
  if (found) return found;
  const pretty = key ? key.replace(/\b\w/g, (c) => c.toUpperCase()) : "General";
  return { ...DEFAULT_CONFIG, key: key || "general", name: pretty, examinerRole: `senior LGCSE ${pretty} examiner` };
}

export function listSubjectConfigKeys(): string[] {
  return Object.keys(CONFIGS);
}
