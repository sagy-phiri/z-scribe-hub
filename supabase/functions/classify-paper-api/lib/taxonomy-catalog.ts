type SyllabusData = {
  subject_code?: string;
  subject_name?: string;
  topics?: ReadonlyArray<{
    code?: string;
    title?: string;
    subtopics?: ReadonlyArray<{ code?: string; title?: string; content_points?: readonly string[] }>;
  }>;
};

type SyllabusEntry = {
  id: string;
  label: string;
  subjectCode: string;
  subjectName: string;
  load: () => Promise<SyllabusData>;
};

const SYLLABUS_CATALOG: SyllabusEntry[] = [
  {
    id: "lgcse-biology-0180",
    label: "LGCSE Biology (0180)",
    subjectCode: "0180",
    subjectName: "Biology",
    load: async () => (await import("./subject-taxonomies/biology.ts")).taxonomy,
  },
  {
    id: "lgcse-physical-science-0181",
    label: "LGCSE Physical Science (0181)",
    subjectCode: "0181",
    subjectName: "Physical Science",
    load: async () => (await import("./subject-taxonomies/physical-science.ts")).taxonomy,
  },
  {
    id: "lgcse-mathematics-0178",
    label: "LGCSE Mathematics (0178)",
    subjectCode: "0178",
    subjectName: "Mathematics",
    load: async () => (await import("./subject-taxonomies/mathematics.ts")).taxonomy,
  },
  {
    id: "lgcse-agriculture-0179",
    label: "LGCSE Agriculture (0179)",
    subjectCode: "0179",
    subjectName: "Agriculture",
    load: async () => (await import("./subject-taxonomies/agriculture.ts")).taxonomy,
  },
  {
    id: "lgcse-geography-0183",
    label: "LGCSE Geography (0183)",
    subjectCode: "0183",
    subjectName: "Geography",
    load: async () => (await import("./subject-taxonomies/geography.ts")).taxonomy,
  },
  {
    id: "lgcse-accounting-0187",
    label: "LGCSE Accounting (0187)",
    subjectCode: "0187",
    subjectName: "Accounting",
    load: async () => (await import("./subject-taxonomies/accounting.ts")).taxonomy,
  },
  {
    id: "lgcse-english-language-0175",
    label: "LGCSE English Language (0175)",
    subjectCode: "0175",
    subjectName: "English Language",
    load: async () => (await import("./subject-taxonomies/english-language.ts")).taxonomy,
  },
];

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findSyllabus(subject: string): SyllabusEntry | undefined {
  const normalized = normalize(subject);
  return SYLLABUS_CATALOG.find((syllabus) =>
    [syllabus.id, syllabus.label, syllabus.subjectCode, syllabus.subjectName]
      .some((value) => normalize(value) === normalized)
  );
}

export function supportsSubject(subject: string): boolean {
  return Boolean(findSyllabus(subject));
}

export async function loadSyllabus(subject: string): Promise<SyllabusData | undefined> {
  return await findSyllabus(subject)?.load();
}
