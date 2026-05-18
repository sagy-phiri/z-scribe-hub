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
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Reuse a cached paper unless user wants a fresh one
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

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: "You are a senior LGCSE examiner from ECoL (Examinations Council of Lesotho). You write authentic mock exam papers that mirror real ECOL papers exactly: same phrasing, same command words, same mark allocation, same structure.",
          },
          {
            role: "user",
            content: `Generate an authentic LGCSE ${subjectKey} ${paperType.toUpperCase()} mock exam paper.

REQUIREMENTS:
- ${config.count} questions, total ${config.totalMarks} marks, ${config.duration} minutes
- ${config.style}
- Cover a SPREAD of syllabus topics — do not cluster on one area
- Each question MUST include: question_text, marks, marking_scheme (array of accepted answer points), worked_solution (step-by-step ideal answer), command_word, topic, difficulty (easy/medium/hard)
- Marks across the paper must sum to exactly ${config.totalMarks}
- Use ECOL phrasing — formal, precise, no Americanisms
- DIAGRAMS & GRAPHS ARE MANDATORY: AT LEAST 60% of questions MUST refer to a diagram, graph, chart, map, circuit, apparatus, structure, or data table. For EVERY such question, populate "diagram_prompt" with a DETAILED visual description of the diagram/graph the candidate is meant to study (every label, axis, scale, arrow, value, component). Use clean textbook style. Examples: "Bar chart titled 'Monthly rainfall in Maseru 2023', x-axis Jan–Dec, y-axis 0–120 mm, bars showing values 5, 10, 25, 60, 90, 110, 100, 80, 40, 20, 10, 5, white background", or "Labelled diagram of the human heart showing right atrium, left atrium, right ventricle, left ventricle, aorta, pulmonary artery, vena cava, with arrows for blood flow direction".
- For questions WITHOUT a visual, set "diagram_prompt" to an empty string.
- Phrase diagram-based questions naturally: "Study the diagram/graph above and...", "Using the chart shown, calculate...", "Label parts A, B and C on the diagram."`,
          },
        ],
        tools: [{
          type: "function",
          function: {
            name: "create_exam",
            description: "Create an LGCSE mock exam paper",
            parameters: {
              type: "object",
              properties: {
                title: { type: "string" },
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question_number: { type: "number" },
                      question_text: { type: "string" },
                      marks: { type: "number" },
                      marking_scheme: { type: "array", items: { type: "string" } },
                      worked_solution: { type: "string" },
                      command_word: { type: "string" },
                      topic: { type: "string" },
                      difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
                      diagram_prompt: { type: "string", description: "Detailed visual description for the diagram/graph this question refers to. Empty string if no visual is needed." },
                    },
                    required: ["question_number", "question_text", "marks", "marking_scheme", "worked_solution", "command_word", "topic", "difficulty", "diagram_prompt"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["title", "questions"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "create_exam" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) return new Response(JSON.stringify({ error: "Rate limit reached. Try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (response.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error(`AI gateway ${response.status}`);
    }

    const aiData = await response.json();
    const args = JSON.parse(aiData.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments || "{}");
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
