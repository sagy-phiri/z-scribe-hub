// Lenient keyword-based marker for assessment_questions. No AI required.
// POST { assessmentId, answers: { [question_id]: string } }
// Returns per-part { awarded, max, matched, missing, modelAnswer, mistakes }.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const norm = (s: string) =>
  (s || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

function tokenHit(haystack: string, needle: string): boolean {
  const n = norm(needle);
  if (!n) return false;
  const h = ` ${norm(haystack)} `;
  // whole-word-ish match
  return h.includes(` ${n} `) || h.includes(n);
}

// Score a single part against its accepted_keywords + mark_scheme points.
function markPart(studentAnswer: string, part: any) {
  const answer = studentAnswer || "";
  const marks: number = Number(part.marks) || 1;
  const scheme: string[] = Array.isArray(part.mark_scheme) ? part.mark_scheme : [];
  const keywords: string[] = Array.isArray(part.accepted_keywords) ? part.accepted_keywords : [];

  // For each mark-scheme point, check whether ANY of: the point itself, or any
  // keyword the point clearly references, is present in the answer.
  const matched: string[] = [];
  const missing: string[] = [];
  const pool = scheme.length ? scheme : keywords.map((k) => k);

  pool.forEach((point) => {
    // pull salient words (>=4 chars) from the point + include all keywords
    const salient = norm(point).split(" ").filter((w) => w.length >= 4);
    const candidates = [point, ...salient, ...keywords];
    const hit = candidates.some((c) => tokenHit(answer, c));
    (hit ? matched : missing).push(point);
  });

  const total = Math.max(pool.length, 1);
  const ratio = pool.length ? matched.length / total : (answer.trim() ? 0.5 : 0);
  const awarded = Math.min(marks, Math.round(ratio * marks));
  const status = awarded >= marks ? "correct" : awarded > 0 ? "partial" : "incorrect";

  return {
    awarded,
    max: marks,
    status,
    matched,
    missing,
    modelAnswer: part.model_answer ?? null,
    mistakes: Array.isArray(part.common_mistakes) ? part.common_mistakes : [],
    feedback:
      status === "correct"
        ? "Nailed it — all mark-scheme points covered."
        : status === "partial"
        ? `You picked up ${matched.length}/${total} mark-scheme points. Add the missing ones for full marks.`
        : "Missed the key mark-scheme points. Study the model answer, then try again.",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const body = await req.json().catch(() => ({}));
    const assessmentId: string = body.assessmentId;
    const answers: Record<string, string> = body.answers ?? {};
    if (!assessmentId) return json(400, { error: "assessmentId required" });

    const { data: parts, error } = await admin
      .from("assessment_questions")
      .select("*")
      .eq("assessment_id", assessmentId)
      .order("order_index");
    if (error) return json(500, { error: error.message });
    if (!parts?.length) return json(404, { error: "no questions" });

    const results: Record<string, any> = {};
    let awardedTotal = 0;
    let maxTotal = 0;
    for (const p of parts) {
      const r = markPart(answers[p.id] ?? "", p);
      results[p.id] = r;
      awardedTotal += r.awarded;
      maxTotal += r.max;
    }
    const percent = maxTotal ? Math.round((awardedTotal / maxTotal) * 100) : 0;

    return json(200, {
      ok: true,
      assessmentId,
      awardedTotal,
      maxTotal,
      percent,
      overallStatus: percent >= 80 ? "correct" : percent >= 40 ? "partial" : "incorrect",
      parts: results,
    });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});
