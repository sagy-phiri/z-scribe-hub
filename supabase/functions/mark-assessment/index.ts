// Examiner-style marker for assessment_questions.
// POST { assessmentId, answers: { [question_id]: string } }
// Primary: AI examiner (Ollama, OLLAMA_API_KEY_4) marks for meaning against the mark scheme.
// Fallback: strict whole-word coverage check (no marks for blanks or single shared words).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callJsonWithFallback } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const STOP = new Set(("the a an and or of to in into on for with by from is are be it its this that these those as at "
  + "can will which what when where why how their they them there than then also e g eg etc such food body").split(" "));
const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "");
const words = (s: string) => norm(s).split(" ").filter((w) => w.length >= 3 && !STOP.has(w)).map(stem);

function fallbackPoint(answer: string, point: string): boolean {
  const ans = new Set(words(answer));
  // Split alternatives like "picked up/brought" into options; any option satisfying coverage counts.
  const key = words(point.replace(/\(.*?\)/g, " ").replace(/\//g, " "));
  if (!key.length || !ans.size) return false;
  const hit = key.filter((w) => ans.has(w)).length;
  return hit >= Math.max(2, Math.ceil(key.length * 0.5));
}

type PartOut = {
  awarded: number; max: number; status: string; matched: string[]; missing: string[];
  modelAnswer: string | null; mistakes: string[]; feedback: string;
};

function finish(part: any, matched: string[], missing: string[], awardedRaw: number, feedback?: string): PartOut {
  const max = Number(part.marks) || 1;
  const awarded = Math.max(0, Math.min(max, Math.round(awardedRaw)));
  const status = awarded >= max ? "correct" : awarded > 0 ? "partial" : "incorrect";
  return {
    awarded, max, status, matched, missing,
    modelAnswer: part.model_answer ?? null,
    mistakes: Array.isArray(part.common_mistakes) ? part.common_mistakes : [],
    feedback: feedback || (status === "correct"
      ? "Full marks — every mark-scheme point is there."
      : status === "partial"
      ? `You earned ${awarded}/${max}. Add the missing points below.`
      : "Not yet — compare your answer with the model answer and try again."),
  };
}

function fallbackMark(answer: string, part: any): PartOut {
  const scheme: string[] = Array.isArray(part.mark_scheme) ? part.mark_scheme : [];
  if (!answer.trim()) return finish(part, [], scheme, 0, "No answer given.");
  const matched: string[] = [], missing: string[] = [];
  scheme.forEach((p) => (fallbackPoint(answer, p) ? matched : missing).push(p));
  const max = Number(part.marks) || 1;
  const awarded = scheme.length ? Math.floor((matched.length / scheme.length) * max) : 0;
  return finish(part, matched, missing, awarded);
}

async function aiMark(scenario: string, parts: any[], answers: Record<string, string>): Promise<Record<string, PartOut> | null> {
  const toMark = parts.filter((p) => (answers[p.id] ?? "").trim());
  if (!toMark.length) return {};
  const payload = toMark.map((p, i) => ({
    ref: i, command_word: p.command_word, question: p.question_text, marks: Number(p.marks) || 1,
    mark_scheme: p.mark_scheme ?? [], model_answer: p.model_answer ?? "", student_answer: answers[p.id],
  }));
  const system = `You are a fair, experienced LGCSE examiner. Mark each student answer against its mark scheme.
Rules:
- Award a mark for each mark-scheme point the answer genuinely expresses, in any wording (credit meaning, synonyms, minor spelling errors).
- Do NOT award marks for merely repeating words from the question, vague statements, or content that contradicts the science.
- Respect the command word: "define" needs the precise meaning; "explain" needs a reason/because; "describe" needs the steps/features.
- Never exceed the part's marks. Blank or irrelevant answers get 0.
- Feedback: 1-2 short, encouraging sentences to the student saying what earned credit and exactly what to add.
Return JSON: {"results":[{"ref":number,"awarded":number,"matched":[mark-scheme points credited, verbatim],"missing":[points not credited, verbatim],"feedback":string}]}`;
  const user = `Scenario:\n${scenario || "(none)"}\n\nParts to mark:\n${JSON.stringify(payload, null, 2)}`;
  try {
    const out = await callJsonWithFallback<{ results: any[] }>(system, user, {
      temperature: 0.1,
      timeoutMs: 120_000,
      apiKeyEnv: "OLLAMA_API_KEY_4",
      functionName: "mark-assessment",
    });
    const map: Record<string, PartOut> = {};
    for (const r of out?.results ?? []) {
      const p = toMark[Number(r.ref)];
      if (!p) continue;
      map[p.id] = finish(p, Array.isArray(r.matched) ? r.matched : [], Array.isArray(r.missing) ? r.missing : [],
        Number(r.awarded) || 0, typeof r.feedback === "string" ? r.feedback : undefined);
    }
    return Object.keys(map).length === toMark.length ? map : null;
  } catch (e) {
    console.error("AI marking failed, using fallback", (e as Error).message);
    return null;
  }
}

const DEMO_PART = {
  id: "demo-digestion", command_word: "Define", question_text: "Define the term digestion.", marks: 2,
  mark_scheme: [
    "Breakdown of large, insoluble food molecules",
    "into small, soluble molecules that can be absorbed",
  ],
  model_answer: "Digestion is the breakdown of large, insoluble food molecules into small, soluble molecules that can be absorbed into the blood.",
  common_mistakes: ["Saying only 'breaking down food' without mentioning molecules becoming small and soluble"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));

    // Public landing-page demo: fixed server-side question, AI marking only, nothing about the answer is stored.
    if (body.demo === true) {
      const answer = String(body.answer ?? "").slice(0, 600);
      if (answer.trim().length < 3) return json(400, { error: "Please type an answer first." });
      const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("zs-demo:" + ip));
      const ipHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await admin.from("demo_mark_attempts").select("id", { count: "exact", head: true })
        .eq("ip_hash", ipHash).gte("created_at", since);
      if ((count ?? 0) >= 10) return json(429, { error: "You've tried the demo a lot this hour. Create a free account to keep practising." });
      await admin.from("demo_mark_attempts").insert({ ip_hash: ipHash });
      await admin.from("demo_mark_attempts").delete().lt("created_at", new Date(Date.now() - 86400000).toISOString());
      const part = DEMO_PART;
      const ai = await aiMark("", [part], { [part.id]: answer });
      const r = ai?.[part.id];
      if (!r) return json(503, { error: "The AI examiner is unavailable right now, so we couldn't mark this. Please try again in a minute." });
      return json(200, { ok: true, markedBy: "ai", ...r });
    }

    const assessmentId: string = body.assessmentId;
    const answers: Record<string, string> = body.answers ?? {};
    if (!assessmentId) return json(400, { error: "assessmentId required" });

    const [{ data: parts, error }, { data: ao }] = await Promise.all([
      admin.from("assessment_questions").select("*").eq("assessment_id", assessmentId).order("order_index"),
      admin.from("assessment_objects").select("scenario").eq("id", assessmentId).maybeSingle(),
    ]);
    if (error) return json(500, { error: error.message });
    if (!parts?.length) return json(404, { error: "no questions" });

    const ai = await aiMark(ao?.scenario ?? "", parts, answers);
    const results: Record<string, PartOut> = {};
    let awardedTotal = 0, maxTotal = 0;
    for (const p of parts) {
      const ans = answers[p.id] ?? "";
      const r = !ans.trim()
        ? finish(p, [], Array.isArray(p.mark_scheme) ? p.mark_scheme : [], 0, "No answer given.")
        : ai?.[p.id] ?? fallbackMark(ans, p);
      results[p.id] = r;
      awardedTotal += r.awarded;
      maxTotal += r.max;
    }
    const percent = maxTotal ? Math.round((awardedTotal / maxTotal) * 100) : 0;
    return json(200, {
      ok: true, assessmentId, awardedTotal, maxTotal, percent, markedBy: ai ? "ai" : "fallback",
      overallStatus: percent >= 80 ? "correct" : percent >= 40 ? "partial" : "incorrect",
      parts: results,
    });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});
