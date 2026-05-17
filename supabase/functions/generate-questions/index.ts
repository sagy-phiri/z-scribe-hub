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
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await authClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { subjectKey, topicId, subtopic } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Check if questions already exist
    const { data: existing } = await supabase
      .from("practice_questions")
      .select("*")
      .eq("subject_key", subjectKey)
      .eq("topic_id", topicId)
      .eq("subtopic", subtopic);

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ questions: existing }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Generate questions via AI - now 10-15 questions with proper paper references
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `You are an expert LGCSE examiner creating practice questions based on actual LGCSE examiner reports from ECoL (Examinations Council of Lesotho). You have deep knowledge of all past LGCSE papers and examiner reports from 2018-2024. Generate questions that reflect actual exam paper style and content.`,
          },
          {
            role: "user",
            content: `Generate 15 practice questions for "${subtopic}" (${topicId} topic, ${subjectKey} subject) in authentic LGCSE style. 

IMPORTANT REQUIREMENTS:
- Include a mix of difficulties: 5 easy (1-2 marks), 5 medium (3-4 marks), 5 hard (5-8 marks)
- Each question MUST have a realistic paper_reference showing which paper it would come from, e.g. "LGCSE ${subjectKey.charAt(0).toUpperCase() + subjectKey.slice(1)} Paper 1, Q3(a), 2022" or "LGCSE ${subjectKey.charAt(0).toUpperCase() + subjectKey.slice(1)} Paper 2, Q7(b), 2023"
- Use varied years from 2018-2024 in references
- Include examiner_notes with common mistakes students make and what examiners look for
- Make marking_scheme detailed with each marking point on its own line
- Questions should cover different aspects and cognitive levels (recall, application, analysis)`,
          },
        ],
        tools: [{
          type: "function",
          function: {
            name: "create_questions",
            description: "Create LGCSE practice questions with examiner report references",
            parameters: {
              type: "object",
              properties: {
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question_text: { type: "string" },
                      marks: { type: "number" },
                      marking_scheme: { type: "array", items: { type: "string" } },
                      examiner_notes: { type: "string", description: "Common mistakes and what examiners look for" },
                      paper_reference: { type: "string", description: "e.g. LGCSE Biology Paper 2, Q5(a), 2022" },
                      difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
                    },
                    required: ["question_text", "marks", "marking_scheme", "difficulty", "paper_reference", "examiner_notes"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["questions"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "create_questions" } },
      }),
    });

    if (!response.ok) {
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    const parsed = JSON.parse(toolCall?.function?.arguments || "{}");
    const questions = parsed.questions || [];

    // Store in database
    const toInsert = questions.map((q: any) => ({
      subject_key: subjectKey,
      topic_id: topicId,
      subtopic,
      question_text: q.question_text,
      marks: q.marks,
      marking_scheme: q.marking_scheme,
      examiner_notes: q.examiner_notes || null,
      paper_reference: q.paper_reference || `LGCSE ${subtopic} Practice`,
      difficulty: q.difficulty,
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from("practice_questions")
      .insert(toInsert)
      .select();

    if (insertErr) console.error("Insert error:", insertErr);

    return new Response(JSON.stringify({ questions: inserted || toInsert }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
