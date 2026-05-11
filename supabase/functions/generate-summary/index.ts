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
            content: `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor writing comprehensive study notes. The LGCSE follows the Cambridge IGCSE model.

RULES:
- Cover ALL content a student needs to know for this subtopic according to the LGCSE/Cambridge IGCSE syllabus.
- Be thorough — do NOT skip important details, definitions, or concepts.
- Use bullet points (•) for lists. Use numbered lists for steps/processes.
- Use emoji headings for each section.
- For math/science: use $...$ for inline and $$...$$ for block LaTeX. Examples: $E = mc^2$, $\\frac{a}{b}$, $\\sqrt{x}$.
- Use examples relevant to Lesotho and Southern Africa where possible.
- When a diagram or graph is needed (e.g. CEE structure, graphs, cycles, processes, circuits), describe it clearly using ASCII art or structured text diagrams enclosed in a code block.
- Include ALL key definitions, ALL important formulas, ALL processes, ALL relevant diagrams.
- Write as if this is the student's ONLY study resource for this subtopic.`,
          },
          {
            role: "user",
            content: `Create comprehensive LGCSE study notes for "${subtopic}" (${topic}, ${subject}).

Cover EVERYTHING in the syllabus for this subtopic. Use this structure:

🎯 Key Idea
→ Clear 2-3 sentence explanation of what this subtopic is about and why it matters.

📖 Definitions
• Define ALL key terms a student must know for this subtopic
• Each definition should be exam-ready (the kind examiners accept)

📚 Detailed Notes
• Cover ALL the content thoroughly with clear explanations
• Break complex ideas into simple steps
• Use sub-sections if needed
• Include causes, effects, processes, characteristics — whatever applies
• Do NOT leave out any syllabus content

📊 Diagrams & Visual Aids (if applicable)
• When the topic involves a CYCLE, PROCESS, LABELLED STRUCTURE, or COMPARISON, embed an animated diagram by emitting a fenced JSON code block. Use ONE of these schemas:
  - Cycle/process: \`\`\`{"type":"cycle","title":"Water Cycle","steps":["Evaporation","Condensation","Precipitation","Collection"]}\`\`\`
  - Labelled structure (parts on a 0–100 x/y grid): \`\`\`{"type":"labelled","title":"Plant Cell","centerLabel":"Cell","parts":[{"label":"Nucleus","x":50,"y":40},{"label":"Cell wall","x":10,"y":50},{"label":"Chloroplast","x":80,"y":35},{"label":"Vacuole","x":50,"y":80}]}\`\`\`
  - Comparison: \`\`\`{"type":"compare","title":"Mitosis vs Meiosis","items":[{"name":"Mitosis","points":["1 division","2 cells","Identical"]},{"name":"Meiosis","points":["2 divisions","4 cells","Genetic variation"]}]}\`\`\`
• Always wrap diagrams in fenced code blocks containing ONLY the JSON. Keep steps ≤6, parts ≤6, items ≤3.
• If a diagram doesn't fit any schema, fall back to a labelled ASCII diagram in a code block.

🔢 Important Formulas (if applicable)
• List ALL relevant formulas with clear explanation of each variable
• Show worked examples for each formula

🌟 Examples & Applications
• Multiple real-world or exam-style examples showing how concepts work
• Step-by-step worked solutions where applicable
• Include examples relevant to Lesotho/Southern Africa

💡 Exam Tips
• Common mistakes students make and how to avoid them
• What examiners specifically look for
• How marks are awarded for this subtopic
• Memory tricks or mnemonics

✍️ Practice Questions
• 2 easy questions
• 2 medium questions
• 2 hard/application questions
• Include mark allocations [2], [4], etc.

Be THOROUGH, CLEAR, and STUDENT-FRIENDLY. This should be a complete study guide.`,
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
