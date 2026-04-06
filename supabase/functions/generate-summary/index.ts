import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    let body: { subject?: string; topic?: string; subtopic?: string };
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON in request body" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { subject, topic, subtopic } = body;
    if (!subject || !topic || !subtopic) {
      return new Response(JSON.stringify({ error: "Missing subject, topic, or subtopic" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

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
            content: `You are an expert tutor for LGCSE (Lesotho General Certificate of Secondary Education) students. The LGCSE follows the Cambridge IGCSE model.

RULES:
- Be concise. No long paragraphs. Use short sentences.
- Use bullet points (•) for lists.
- Use emoji headings for each section.
- Use examples relevant to Lesotho and Southern Africa where possible.
- For math: use $...$ for inline and $$...$$ for block LaTeX. Examples: $E = mc^2$, $\\frac{a}{b}$, $\\sqrt{x}$.
- Keep each bullet to ONE line max.
- Never repeat information across sections.`,
          },
          {
            role: "user",
            content: `Create a study summary for "${subtopic}" (${topic}, ${subject}).

Use EXACTLY this structure:

🎯 Key Idea
→ 1-2 sentence simple explanation of the concept. What is it and why does it matter?

📚 Core Points
• Point 1 (one line)
• Point 2 (one line)
• Point 3 (one line)
• Point 4 (one line, optional)

🔢 Important Formulas (only if applicable, skip if not a math/science topic)
• Formula with explanation of each variable

🌟 Example / Application
→ One clear real-world or exam-style example showing how the concept works

💡 Exam Tip
→ One specific tip that helps students score marks in exams. What examiners look for, common mistakes to avoid, or a memory trick.

✍️ Quick Practice
• 1 easy question
• 1 medium question  
• 1 hard question

Keep it SHORT, CLEAR, and STUDENT-FRIENDLY. No fluff.`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("AI error:", response.status, text);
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
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const rawText = await response.text();
    if (!rawText || rawText.trim().length === 0) {
      console.error("AI returned empty response body");
      throw new Error("AI returned an empty response");
    }

    let data: any;
    try {
      data = JSON.parse(rawText);
    } catch (parseErr) {
      console.error("Failed to parse AI response:", rawText.substring(0, 500));
      throw new Error("AI returned invalid JSON");
    }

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
