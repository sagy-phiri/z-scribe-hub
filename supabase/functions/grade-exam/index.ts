import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { attemptId } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { data: attempt, error: aErr } = await supabase
      .from("exam_attempts").select("*").eq("id", attemptId).eq("user_id", user.id).single();
    if (aErr || !attempt) throw new Error("Attempt not found");

    const { data: paper, error: pErr } = await supabase
      .from("exam_papers").select("*").eq("id", attempt.paper_id).single();
    if (pErr || !paper) throw new Error("Paper not found");

    const questions = paper.questions as any[];
    const answers = (attempt.answers || {}) as Record<string, string>;

    // Grade each question via AI in one call
    const gradingPayload = questions.map((q) => ({
      question_number: q.question_number,
      question_text: q.question_text,
      marks: q.marks,
      marking_scheme: q.marking_scheme,
      student_answer: answers[String(q.question_number)] || "",
    }));

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are a senior LGCSE examiner. Mark each answer strictly against the marking scheme. Award partial marks for partially correct answers. For blank or empty answers award 0." },
          { role: "user", content: `Mark every question and return per-question marks awarded, brief feedback, and what the student should improve.\n\n${JSON.stringify(gradingPayload)}` },
        ],
        tools: [{
          type: "function",
          function: {
            name: "submit_marks",
            parameters: {
              type: "object",
              properties: {
                results: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question_number: { type: "number" },
                      marks_awarded: { type: "number" },
                      feedback: { type: "string" },
                      improvement: { type: "string" },
                    },
                    required: ["question_number", "marks_awarded", "feedback", "improvement"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["results"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "submit_marks" } },
      }),
    });

    if (!aiRes.ok) {
      if (aiRes.status === 429) return new Response(JSON.stringify({ error: "Rate limit reached." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (aiRes.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error(`AI gateway ${aiRes.status}`);
    }

    const aiData = await aiRes.json();
    const args = JSON.parse(aiData.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments || "{}");
    const results: any[] = args.results || [];

    const totalScore = results.reduce((s, r) => s + (r.marks_awarded || 0), 0);
    const totalMarks = paper.total_marks;
    const percentage = totalMarks > 0 ? +(totalScore / totalMarks * 100).toFixed(2) : 0;

    const boundaries = paper.grade_boundaries as Record<string, number>;
    const grade = (["A","B","C","D","E"].find(g => percentage >= boundaries[g])) || "U";

    const breakdown = questions.map((q) => {
      const r = results.find(x => x.question_number === q.question_number) || { marks_awarded: 0, feedback: "Not marked", improvement: "" };
      return {
        question_number: q.question_number,
        question_text: q.question_text,
        topic: q.topic,
        marks: q.marks,
        marks_awarded: r.marks_awarded,
        student_answer: answers[String(q.question_number)] || "",
        marking_scheme: q.marking_scheme,
        worked_solution: q.worked_solution,
        feedback: r.feedback,
        improvement: r.improvement,
      };
    });

    const { data: updated, error: uErr } = await supabase
      .from("exam_attempts")
      .update({
        breakdown,
        total_score: totalScore,
        total_marks: totalMarks,
        percentage,
        predicted_grade: grade,
        status: "graded",
        submitted_at: new Date().toISOString(),
      })
      .eq("id", attemptId)
      .select()
      .single();
    if (uErr) throw uErr;

    return new Response(JSON.stringify({ attempt: updated }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("grade-exam error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
