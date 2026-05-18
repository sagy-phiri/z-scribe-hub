// mark-answer — non-AI keyword/marking-point grader. Always works, even with AI down.
// Uses zscribe_questions first (richer fields), falls back to practice_questions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function tokenize(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { questionId, studentAnswer, source } = await req.json();
    if (typeof questionId !== "string" || typeof studentAnswer !== "string") {
      return json(400, { error: "questionId and studentAnswer required" });
    }
    if (studentAnswer.length > 5000) return json(400, { error: "answer too long" });

    let q: any = null;
    if (source === "zscribe" || !source) {
      const { data } = await admin.from("zscribe_questions")
        .select("question_text, marks, marking_points, accepted_keywords, model_answer, common_mistakes, explanation")
        .eq("id", questionId).maybeSingle();
      q = data;
    }
    if (!q) {
      const { data } = await admin.from("practice_questions")
        .select("question_text, marks, marking_scheme, examiner_notes")
        .eq("id", questionId).maybeSingle();
      if (data) {
        q = {
          question_text: data.question_text, marks: data.marks,
          marking_points: data.marking_scheme || [],
          accepted_keywords: [],
          model_answer: null,
          common_mistakes: [],
          explanation: data.examiner_notes,
        };
      }
    }
    if (!q) return json(404, { error: "Question not found" });

    const maxMarks = Number(q.marks) || 0;
    const ans = studentAnswer.toLowerCase();
    const answerTokens = new Set(tokenize(studentAnswer));

    const points: string[] = (q.marking_points || []).map(String);
    const keywords: string[] = (q.accepted_keywords || []).map(String);

    const matchedPoints: string[] = [];
    const missingPoints: string[] = [];
    for (const p of points) {
      const tokens = tokenize(p);
      if (!tokens.length) { missingPoints.push(p); continue; }
      const hits = tokens.filter((t) => answerTokens.has(t)).length;
      if (hits / tokens.length >= 0.5 || ans.includes(p.toLowerCase())) matchedPoints.push(p);
      else missingPoints.push(p);
    }

    const keywordHits = keywords.filter((k) => ans.includes(k.toLowerCase())).length;

    // Score: weight marking points 70%, keywords 30%
    const pointRatio = points.length ? matchedPoints.length / points.length : 0;
    const kwRatio = keywords.length ? keywordHits / keywords.length : 0;
    const blend = points.length && keywords.length ? pointRatio * 0.7 + kwRatio * 0.3
                : points.length ? pointRatio
                : keywords.length ? kwRatio
                : Math.min(1, answerTokens.size / 20); // length-based floor when nothing to compare

    const pointsAwarded = Math.max(0, Math.min(maxMarks, Math.round(blend * maxMarks)));
    const correct = maxMarks > 0 && pointsAwarded >= maxMarks;

    const summary = correct
      ? "Excellent — you covered the marking points."
      : pointsAwarded > 0
        ? `Partial credit: you hit ${matchedPoints.length} of ${points.length || keywords.length} key idea(s).`
        : "No marking points detected. Compare with the model answer below.";

    return json(200, {
      pointsAwarded, maxMarks, correct,
      feedback: summary,
      improvementTips: missingPoints.length
        ? `Try to also mention: ${missingPoints.slice(0, 3).join("; ")}`
        : "Strong answer — keep using these terms in your exam.",
      matchedPoints, missingPoints,
      modelAnswer: q.model_answer,
      commonMistakes: q.common_mistakes || [],
      explanation: q.explanation,
      source: "keyword_marking",
    });
  } catch (e) {
    console.error("mark-answer error", e);
    return json(500, { error: e instanceof Error ? e.message : "Unknown" });
  }
});
