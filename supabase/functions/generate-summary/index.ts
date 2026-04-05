import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { subject, topic, subtopic } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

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
            content: "You are an expert tutor creating study summaries for LGCSE (Lesotho General Certificate of Secondary Education) students. The LGCSE is based on the Cambridge IGCSE model and is administered by the Examinations Council of Lesotho (ECoL). Be clear, structured, and engaging. Use emoji headings for sections. Use examples relevant to Lesotho and Southern Africa where appropriate. IMPORTANT: For all mathematical equations, formulas, and expressions, wrap them in dollar signs for LaTeX rendering. Use $...$ for inline math and $$...$$ for display/block equations. For example: $E = mc^2$, $v = u + at$, $$F = ma$$, $\\frac{a}{b}$, $\\sqrt{x}$, $x^2 + 3x + 2 = 0$. Always use LaTeX notation for subscripts, superscripts, fractions, square roots, Greek letters etc.",
          },
          {
            role: "user",
            content: `Create a comprehensive study summary for "${subtopic}" (part of ${topic} in ${subject}). Include:

🎯 Quick Summary:
• 3-4 bullet points of core concepts
• What it's used for and why it's important

📚 Key Concepts:
• Break down main ideas with step-by-step explanations

🔢 Important Formulas (if applicable):
• Clear format with explanation of variables

💡 Memory Tricks:
• Mnemonics and visual associations

🌟 Real-Life Applications:
• Everyday examples and practical scenarios

✍️ Practice Questions:
• 3 questions of increasing difficulty

Make it engaging and student-friendly. Use clear formatting.`,
          },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content || "No summary generated.";

    return new Response(JSON.stringify({ summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
