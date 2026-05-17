import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { questionId, studentAnswer } = await req.json();
    if (typeof questionId !== "string" || typeof studentAnswer !== "string" || studentAnswer.length > 5000) {
      return new Response(JSON.stringify({ error: "Invalid input" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Server-side fetch of authoritative question + marking scheme
    const { data: q, error: qErr } = await supabase
      .from("practice_questions")
      .select("question_text, marking_scheme, marks")
      .eq("id", questionId)
      .maybeSingle();
    if (qErr || !q) {
      return new Response(JSON.stringify({ error: "Question not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are an experienced LGCSE examiner marking student answers according to Cambridge marking schemes. Be fair but strict." },
          { role: "user", content: `Question: ${q.question_text}\nMarking Scheme: ${(q.marking_scheme || []).join("; ")}\nMax Marks: ${q.marks}\nStudent's Answer: ${studentAnswer}\n\nEvaluate this answer according to the marking scheme.` },
        ],
        tools: [{
          type: "function",
          function: {
            name: "evaluate_answer",
            description: "Evaluate the student's answer",
            parameters: {
              type: "object",
              properties: {
                pointsAwarded: { type: "number" },
                correct: { type: "boolean" },
                feedback: { type: "string" },
                improvementTips: { type: "string" },
              },
              required: ["pointsAwarded", "correct", "feedback", "improvementTips"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "evaluate_answer" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) return new Response(JSON.stringify({ error: "Rate limited" }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (response.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    const result = JSON.parse(toolCall?.function?.arguments || "{}");

    // Clamp points server-side so leaderboard XP cannot be inflated
    const maxMarks = Number(q.marks) || 0;
    let pts = Number(result.pointsAwarded) || 0;
    if (pts < 0) pts = 0;
    if (pts > maxMarks) pts = maxMarks;
    result.pointsAwarded = pts;
    result.correct = !!result.correct && pts >= maxMarks;
    result.maxMarks = maxMarks;

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
