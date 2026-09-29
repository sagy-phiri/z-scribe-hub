import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callJsonWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await authClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { subjectKey, paperType, forceNew } = await req.json();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    if (!forceNew) {
      const { data: cached } = await supabase
        .from("exam_papers")
        .select("*")
        .eq("subject_key", subjectKey)
        .eq("paper_type", paperType)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cached) {
        return new Response(JSON.stringify({ paper: cached }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const config = paperType === "paper1"
      ? { duration: 60, totalMarks: 40, count: 20, style: "Paper 1: short structured questions, mostly recall and application. 1-3 marks each. Mix command words: 'state', 'define', 'identify', 'calculate', 'name'." }
      : { duration: 120, totalMarks: 80, count: 12, style: "Paper 2: longer structured questions with multiple parts (a, b, c). 4-10 marks each. Higher cognitive demand: 'explain', 'describe', 'evaluate', 'analyse', 'suggest', 'compare'." };

    const systemPrompt = "You are a senior LGCSE examiner from ECoL (Examinations Council of Lesotho). You write authentic mock exam papers that mirror real ECOL papers exactly: same phrasing, same command words, same mark allocation, same structure.";
    const userPrompt = `Generate an authentic LGCSE ${subjectKey} ${paperType.toUpperCase()} mock exam paper.

REQUIREMENTS:
- ${config.count} questions, total ${config.totalMarks} marks, ${config.duration} minutes
- ${config.style}
- Cover a SPREAD of syllabus topics — do not cluster on one area
- Marks across the paper must sum to exactly ${config.totalMarks}
- Use ECOL phrasing — formal, precise
- DIAGRAMS & GRAPHS: AT LEAST 60% of questions MUST refer to a diagram/graph/chart/map/circuit/apparatus/structure/data table. For those, populate "diagram_prompt" with a DETAILED visual description (every label, axis, scale, arrow, value). Otherwise empty string.

Return JSON with EXACTLY this shape:
{
  "title": string,
  "questions": [
    {
      "question_number": number,
      "question_text": string,
      "marks": number,
      "marking_scheme": string[],
      "worked_solution": string,
      "command_word": string,
      "topic": string,
      "difficulty": "easy" | "medium" | "hard",
      "diagram_prompt": string
    }
  ]
}`;

    let args: any;
    try {
      args = await callJsonWithFallback(systemPrompt, userPrompt, { functionName: "generate-exam-paper", userId: user.id, apiKeyEnv: "OLLAMA_API_KEY_5" });
    } catch (e) {
      if (isCreditsExhaustedError(e)) return creditsExhaustedResponse(corsHeaders);
      throw e;
    }
    const questions = args.questions || [];
    const totalMarks = questions.reduce((s: number, q: any) => s + (q.marks || 0), 0);

    const { data: inserted, error: insErr } = await supabase
      .from("exam_papers")
      .insert({
        subject_key: subjectKey,
        paper_type: paperType,
        title: args.title || `${subjectKey} ${paperType} Mock`,
        duration_minutes: config.duration,
        total_marks: totalMarks,
        questions,
      })
      .select()
      .single();

    if (insErr) throw insErr;

    return new Response(JSON.stringify({ paper: inserted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-exam-paper error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
