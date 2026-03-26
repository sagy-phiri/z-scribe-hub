import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { image } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    // Use Gemini vision to analyze the image
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You are an expert LGCSE tutor AI. When given an image of a question:
1. Extract and restate the question clearly
2. Explain it in simple, beginner-friendly terms
3. Provide a detailed step-by-step solution

Format your response as JSON with these fields:
- question: the detected question text
- explanation: simple explanation of what the question is asking and key concepts
- solution: step-by-step solution with clear reasoning

Keep explanations friendly, use simple language, and relate to real-world examples where possible.`,
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Analyze this question image. Extract the question, explain it simply, and provide a step-by-step solution." },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
        tools: [{
          type: "function",
          function: {
            name: "analyze_question",
            description: "Return the analyzed question with explanation and solution",
            parameters: {
              type: "object",
              properties: {
                question: { type: "string", description: "The extracted question text" },
                explanation: { type: "string", description: "Simple explanation of the question and concepts" },
                solution: { type: "string", description: "Step-by-step solution" },
              },
              required: ["question", "explanation", "solution"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "analyze_question" } },
      }),
    });

    if (!response.ok) {
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    const parsed = JSON.parse(toolCall?.function?.arguments || "{}");

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ 
      question: "Error",
      explanation: "Failed to analyze the image. Please try again with a clearer photo.",
      solution: "",
    }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
