// Condenses a full syllabus taxonomy (topics → subtopics → content_points)
// into a tiny code→title map so prompts stay small (~200-300 tokens instead of
// thousands). Browser-safe: used by both the client and the server route.

export type CompactTaxonomy = {
  subject: string;
  /** subtopic code → subtopic title */
  subtopics: Record<string, string>;
  /** topic code → topic title */
  topics: Record<string, string>;
  /** subtopic code → owning topic code */
  parents: Record<string, string>;
};

type RawSubtopic = { code?: string; title?: string; content_points?: readonly string[] };
type RawTopic = { code?: string; title?: string; subtopics?: readonly RawSubtopic[] };
type RawSyllabus = { subject_name?: string; subject_code?: string; topics?: readonly RawTopic[] };

export function compactTaxonomy(raw: unknown): CompactTaxonomy {
  const data = (typeof raw === "string" ? safeParse(raw) : raw) as RawSyllabus | null;
  const out: CompactTaxonomy = {
    subject: [data?.subject_name, data?.subject_code].filter(Boolean).join(" ") || "Syllabus",
    subtopics: {},
    topics: {},
    parents: {},
  };
  for (const topic of data?.topics ?? []) {
    if (!topic?.code) continue;
    out.topics[topic.code] = topic.title ?? topic.code;
    for (const sub of topic.subtopics ?? []) {
      if (!sub?.code) continue;
      out.subtopics[sub.code] = sub.title ?? sub.code;
      out.parents[sub.code] = topic.code;
    }
  }
  return out;
}

/** One compact line per subtopic: `CODE|TOPIC_CODE|Title`. */
export function taxonomyPromptBlock(compact: CompactTaxonomy): string {
  return Object.entries(compact.subtopics)
    .map(([code, title]) => `${code}|${compact.parents[code] ?? ""}|${title}`)
    .join("\n");
}

/** Full content points for one subtopic — looked up AFTER classification, never sent wholesale. */
export function contentPointsFor(raw: unknown, subtopicCode: string): string[] {
  const data = (typeof raw === "string" ? safeParse(raw) : raw) as RawSyllabus | null;
  for (const topic of data?.topics ?? []) {
    for (const sub of topic.subtopics ?? []) {
      if (sub?.code === subtopicCode) return [...(sub.content_points ?? [])];
    }
  }
  return [];
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
