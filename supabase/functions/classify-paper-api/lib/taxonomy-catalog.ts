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

const MAPPER_SUBJECT_CODES: Record<string, string> = {
  biology: "0180",
  "LGCSE Physical Science (0181)": "0181",
  mathematics: "0178",
  agriculture: "0179",
  geography: "0183",
  accounting: "0187",
  englishLanguage: "0175",
};
const syllabusCache = new Map<string, { expiresAt: number; syllabus: SyllabusData }>();

export class SyllabusMapperApiError extends Error {
  constructor(message: string, readonly status = 503) {
    super(message);
    this.name = "SyllabusMapperApiError";
  }
}

export function mapperSubjectCode(subject: string): string {
  const mapped = MAPPER_SUBJECT_CODES[subject]
    ?? Object.entries(MAPPER_SUBJECT_CODES).find(([key]) => normalize(key) === normalize(subject))?.[1];
  return mapped ?? SYLLABUS_CATALOG.find(entry =>
    [entry.id, entry.label, entry.subjectCode, entry.subjectName]
      .some(value => normalize(value) === normalize(subject)),
  )?.subjectCode ?? subject;
}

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

export async function loadMapperSyllabus(
  subject: string,
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<SyllabusData> {
  if (!baseUrl || !apiKey) {
    throw new SyllabusMapperApiError(
      "The syllabus mapper is not configured on the server. Set SYLLABUS_MAPPER_BASE_URL and SYLLABUS_MAPPER_API_KEY.",
    );
  }
  const code = mapperSubjectCode(subject);
  const cacheKey = `${baseUrl.replace(/\/+$/, "")}|${code}`;
  const cached = syllabusCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.syllabus;

  let endpoint: URL;
  try {
    endpoint = new URL(`${baseUrl.replace(/\/+$/, "")}/api/public/v1/syllabi`);
  } catch {
    throw new SyllabusMapperApiError("The syllabus mapper URL is not configured correctly.");
  }
  if (!["http:", "https:"].includes(endpoint.protocol)) {
    throw new SyllabusMapperApiError("The syllabus mapper URL must use HTTP or HTTPS.");
  }

  const controller = new AbortController();
  const abortFromRequest = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromRequest();
  signal?.addEventListener("abort", abortFromRequest, { once: true });
  const timeout = setTimeout(() => controller.abort("timeout"), 12_000);
  try {
    const response = await fetch(endpoint.toString(), {
      headers: { "x-api-key": apiKey },
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new SyllabusMapperApiError(
          "The syllabus mapper rejected its server API key. Check SYLLABUS_MAPPER_API_KEY.",
          response.status,
        );
      }
      if (response.status === 429) {
        throw new SyllabusMapperApiError("The syllabus mapper is rate-limited; retry shortly.", 429);
      }
      throw new SyllabusMapperApiError("The syllabus mapper could not load its syllabus catalog.", response.status);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SyllabusMapperApiError("The syllabus mapper returned an invalid syllabus catalog.", 502);
    }
    if (!body || typeof body !== "object" || !("subjects" in body) || !Array.isArray(body.subjects)) {
      throw new SyllabusMapperApiError("The syllabus mapper returned an invalid syllabus catalog.", 502);
    }
    const normalizedCode = normalize(code);
    const syllabus = body.subjects.find((candidate): candidate is SyllabusData => {
      if (!candidate || typeof candidate !== "object") return false;
      const item = candidate as SyllabusData;
      return typeof item.subject_code === "string" && normalize(item.subject_code) === normalizedCode;
    });
    if (!syllabus?.topics?.length) {
      throw new SyllabusMapperApiError(
        `No syllabus found for subject "${code}" in the syllabus mapper.`,
        400,
      );
    }
    syllabusCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, syllabus });
    return syllabus;
  } catch (error) {
    if (error instanceof SyllabusMapperApiError) throw error;
    if (controller.signal.aborted) {
      throw new SyllabusMapperApiError(
        signal?.aborted
          ? "Syllabus lookup was cancelled."
          : "The syllabus mapper took too long to load its syllabus catalog.",
        504,
      );
    }
    throw new SyllabusMapperApiError("The syllabus mapper could not be reached. Check its URL and network access.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromRequest);
  }
}
