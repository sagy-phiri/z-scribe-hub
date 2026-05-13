import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    let body: { subject?: string; topic?: string; subtopic?: string; learningStyle?: string };
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON in request body" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { subject, topic, subtopic, learningStyle } = body;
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

📊 Diagrams & Visual Aids (REQUIRED — be generous, this is critical)
• You MUST embed ${learningStyle === "visual" ? "AT LEAST 4 and ideally 5–7" : "AT LEAST 2 and ideally 3–5"} real image diagrams in this summary. Visual learners depend on them.
• Place a diagram next to EVERY concept that has any visual aspect: structures, processes, cycles, graphs, circuits, apparatus, anatomy, geography/maps, geometry, forces, waves, reactions, food chains, ecosystems, equipment setups, historical artefacts, etc.
• Spread diagrams throughout the notes — do NOT cluster them all in one section. Insert one immediately after each relevant concept inline within 📚 Detailed Notes, 🌟 Examples & Applications, and any other section where it helps.
• Required format — emit a fenced JSON code block containing ONLY:
  \`\`\`{"type":"image","title":"<short caption>","prompt":"<DETAILED visual description listing every label, arrow, axis, and component, plus style: clean flat textbook illustration, white background>"}\`\`\`
  Example: "Labelled cross-section of a plant cell showing nucleus, cell wall, cell membrane, chloroplast, large central vacuole, cytoplasm and mitochondria, thin black arrows pointing to each labelled part, white background, clean textbook style".
• Each prompt MUST be specific and detailed (≥20 words). NEVER vague like "diagram of a cell". NEVER ASCII art.
• If a graph is relevant, include one (axes labelled, units, key data points, title).
• Schematic fallbacks (use sparingly, in addition to — not instead of — image diagrams):
  - Cycle: \`\`\`{"type":"cycle","title":"Water Cycle","steps":["Evaporation","Condensation","Precipitation","Collection"]}\`\`\`
  - Labelled (0–100 grid): \`\`\`{"type":"labelled","title":"...","centerLabel":"...","parts":[{"label":"...","x":50,"y":40}]}\`\`\`
  - Compare: \`\`\`{"type":"compare","title":"...","items":[{"name":"...","points":["..."]}]}\`\`\`
• Always wrap diagrams in fenced code blocks containing ONLY the JSON.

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
