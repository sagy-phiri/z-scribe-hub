export type SubjectConfig = {
  key: string;
  name: string;
  defaultCommandWords: string[];
  validationRules: string[];
  systemPrompt: string;
  defaults: {
    difficulty: string;
    marks: number;
    questionTypes: string[];
  };
};

const SUBJECT_CONFIGS: Record<string, SubjectConfig> = {
  biology: {
    key: "biology",
    name: "Biology",
    defaultCommandWords: ["state", "describe", "explain", "compare"],
    validationRules: [
      "syllabus alignment",
      "realistic biological context",
      "accepted biological terminology",
      "mark scheme matches the question",
    ],
    systemPrompt: "You are a senior LGCSE biology examiner writing original, syllabus-aligned biology questions.",
    defaults: {
      difficulty: "medium",
      marks: 4,
      questionTypes: ["short_answer", "structured", "data_response"],
    },
  },
  chemistry: {
    key: "chemistry",
    name: "Chemistry",
    defaultCommandWords: ["state", "describe", "explain", "calculate"],
    validationRules: [
      "syllabus alignment",
      "equation balance",
      "acceptable chemical terminology",
      "mark scheme matches the question",
    ],
    systemPrompt: "You are a senior LGCSE chemistry examiner writing original, syllabus-aligned chemistry questions.",
    defaults: {
      difficulty: "medium",
      marks: 4,
      questionTypes: ["short_answer", "structured", "calculation", "data_response"],
    },
  },
  physics: {
    key: "physics",
    name: "Physics",
    defaultCommandWords: ["define", "calculate", "explain", "compare"],
    validationRules: [
      "syllabus alignment",
      "units are consistent",
      "equations are physically valid",
      "mark scheme matches the question",
    ],
    systemPrompt: "You are a senior LGCSE physics examiner writing original, syllabus-aligned physics questions.",
    defaults: {
      difficulty: "medium",
      marks: 4,
      questionTypes: ["calculation", "structured", "graph_analysis", "data_response"],
    },
  },
  mathematics: {
    key: "mathematics",
    name: "Mathematics",
    defaultCommandWords: ["calculate", "solve", "show", "prove"],
    validationRules: [
      "syllabus alignment",
      "correct calculation and units",
      "equations are internally consistent",
      "mark scheme matches the question",
    ],
    systemPrompt: "You are a senior mathematics examiner writing original, syllabus-aligned mathematical problems.",
    defaults: {
      difficulty: "medium",
      marks: 4,
      questionTypes: ["calculation", "algebra", "graph", "problem_solving"],
    },
  },
};

export function normalizeSubjectKey(subject?: string | null): string {
  const raw = (subject ?? "").trim().toLowerCase();
  const map: Record<string, string> = {
    biology: "biology",
    chemistry: "chemistry",
    physics: "physics",
    mathematics: "mathematics",
    maths: "mathematics",
  };
  return map[raw] || raw;
}

export function getSubjectConfig(subject?: string | null): SubjectConfig {
  const key = normalizeSubjectKey(subject);
  return SUBJECT_CONFIGS[key] || {
    key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    defaultCommandWords: ["state", "describe", "explain"],
    validationRules: ["syllabus alignment", "mark scheme matches the question"],
    systemPrompt: `You are a senior examiner writing original, syllabus-aligned ${key} questions.`,
    defaults: {
      difficulty: "medium",
      marks: 4,
      questionTypes: ["short_answer"],
    },
  };
}
