import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import officialPoints from "@/data/officialSyllabusPoints.json";

// Exact ECoL LGCSE syllabus objectives extracted from the official PDFs
// (Mathematics, Physical Science → chemistry + physics, Agriculture).
type OfficialPoint = { s: string; t: string; u: string; c: string; x: string; o: number; tier: string; sec: string };
const OFFICIAL = officialPoints as OfficialPoint[];

export const OFFICIAL_SUBJECTS = new Set(OFFICIAL.map((p) => p.s));

/** Subjects the examiner can run against (the app subject map, minus the combined Physical Science alias). */
export const EXAMINER_SUBJECTS = Object.entries(subjects)
  .filter(([key]) => !key.includes("Physical Science"))
  .map(([key, s]) => ({ key, name: s.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const subjectName = (key: string) => subjects[key]?.name ?? key;

export function buildContentPointRows(subjectKey: string) {
  if (OFFICIAL_SUBJECTS.has(subjectKey)) {
    return OFFICIAL.filter((p) => p.s === subjectKey).map((p) => ({
      subject_key: p.s,
      topic_id: p.t,
      subtopic: p.u,
      code: p.c,
      content_point_text: p.x,
      objective_text: `Candidates should be able to ${p.x}`,
      sort_order: p.o,
      tier: p.tier,
      notes: `Syllabus section: ${p.sec}`,
      is_active: true,
      coverage_target: 3,
    }));
  }
  const subject = subjects[subjectKey];
  if (!subject) return [];
  let order = 0;
  return subject.topics.flatMap((topic) =>
    topic.subtopics.map((subtopic, i) => {
      order += 1;
      const text = `${subject.name}: ${topic.name} — ${subtopic}`;
      return {
        subject_key: subjectKey,
        topic_id: topic.id,
        subtopic,
        code: `${subjectKey}.${topic.id}.${i + 1}`,
        content_point_text: text,
        objective_text: text,
        sort_order: order,
        tier: "core",
        notes: null as string | null,
        is_active: true,
        coverage_target: 3,
      };
    }),
  );
}

/** Inserts any missing objectives for a subject (matched by code). Returns count inserted. */
export async function seedSubject(subjectKey: string): Promise<number> {
  const rows = buildContentPointRows(subjectKey);
  if (!rows.length) return 0;
  const { data: existing, error } = await supabase
    .from("syllabus_content_points")
    .select("code")
    .eq("subject_key", subjectKey)
    .limit(5000);
  if (error) throw error;
  const seen = new Set((existing ?? []).map((r) => r.code));
  const missing = rows.filter((r) => !seen.has(r.code));
  for (let i = 0; i < missing.length; i += 200) {
    const { error: insErr } = await supabase.from("syllabus_content_points").insert(missing.slice(i, i + 200));
    if (insErr) throw insErr;
  }
  return missing.length;
}

let inFlight: Promise<{ seeded: string[]; inserted: number }> | null = null;

/** Seeds every subject that currently has zero objectives (deduped across concurrent calls). */
export function seedEmptySubjects(): Promise<{ seeded: string[]; inserted: number }> {
  if (!inFlight) inFlight = runSeedEmpty().finally(() => { inFlight = null; });
  return inFlight;
}

async function runSeedEmpty(): Promise<{ seeded: string[]; inserted: number }> {
  const { data, error } = await supabase.from("syllabus_content_points").select("subject_key").limit(10000);
  if (error) throw error;
  const have = new Set((data ?? []).map((r) => r.subject_key));
  const seeded: string[] = [];
  let inserted = 0;
  for (const { key } of EXAMINER_SUBJECTS) {
    // Official subjects always top up (inserts only missing codes); others seed only when empty.
    if (have.has(key) && !OFFICIAL_SUBJECTS.has(key)) continue;
    const n = await seedSubject(key);
    if (n > 0) { seeded.push(key); inserted += n; }
  }
  return { seeded, inserted };
}
