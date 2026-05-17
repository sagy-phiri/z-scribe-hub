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

    const { batchSize = 5, offset = 0 } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get all subtopics from the subjects data
    const allSubtopics = getAllSubtopics();
    const batch = allSubtopics.slice(offset, offset + batchSize);

    if (batch.length === 0) {
      return new Response(JSON.stringify({ done: true, total: allSubtopics.length, generated: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let generated = 0;
    for (const item of batch) {
      // Check if already cached
      const { data: existing } = await supabase
        .from("study_summaries")
        .select("id")
        .eq("subject_key", item.subjectKey)
        .eq("topic_id", item.topicId)
        .eq("subtopic", item.subtopic)
        .maybeSingle();

      if (existing) continue;

      try {
        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash-lite",
            messages: [
              {
                role: "system",
                content: "You are an expert tutor creating study summaries for LGCSE students. Be clear, structured, and engaging. Use emoji headings.",
              },
              {
                role: "user",
                content: `Create a study summary for "${item.subtopic}" (${item.topicName} in ${item.subjectName}). Include:\n🎯 Quick Summary (3-4 bullets)\n📚 Key Concepts\n🔢 Formulas (if applicable)\n💡 Memory Tricks\n🌟 Real-Life Applications\n✍️ 3 Practice Questions`,
              },
            ],
          }),
        });

        if (response.status === 429) {
          // Rate limited, return what we have
          return new Response(JSON.stringify({
            done: false,
            total: allSubtopics.length,
            generated,
            nextOffset: offset + generated,
            rateLimited: true,
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (!response.ok) continue;

        const data = await response.json();
        const summary = data.choices?.[0]?.message?.content || "";

        if (summary) {
          await supabase.from("study_summaries").upsert({
            subject_key: item.subjectKey,
            topic_id: item.topicId,
            subtopic: item.subtopic,
            summary,
          }, { onConflict: "subject_key,topic_id,subtopic" });
          generated++;
        }

        // Small delay to avoid rate limiting
        await new Promise(r => setTimeout(r, 500));
      } catch (e) {
        console.error(`Error generating summary for ${item.subtopic}:`, e);
      }
    }

    return new Response(JSON.stringify({
      done: offset + batchSize >= allSubtopics.length,
      total: allSubtopics.length,
      generated,
      nextOffset: offset + batchSize,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function getAllSubtopics() {
  // Hardcoded list matching src/data/subjects.ts
  const subjects: Record<string, { name: string; topics: { id: string; name: string; subtopics: string[] }[] }> = {
    mathematics: {
      name: "Mathematics",
      topics: [
        { id: "number", name: "Number", subtopics: ["Types of Number", "Squares & Cubes", "Directed Numbers", "Fractions, Decimals & Percentages", "Ordering", "Standard Form", "Ratio & Proportion", "Estimation & Limits of Accuracy"] },
        { id: "algebra", name: "Algebra & Graphs", subtopics: ["Algebraic Expressions", "Equations", "Inequalities", "Sequences", "Simultaneous Equations", "Quadratic Equations", "Proportion", "Graphs of Functions", "Differentiation"] },
        { id: "geometry", name: "Geometry", subtopics: ["Angles", "Properties of Shapes", "Symmetry", "Similarity & Congruence", "Constructions & Loci", "Circle Theorems", "Trigonometry", "Mensuration"] },
        { id: "coordinate", name: "Coordinate Geometry", subtopics: ["Straight Line Graphs", "Gradient & Intercept", "Equations of Lines", "Parallel & Perpendicular Lines"] },
        { id: "vectors", name: "Vectors & Transformations", subtopics: ["Vectors", "Column Vectors", "Translations", "Reflections", "Rotations", "Enlargements", "Combined Transformations", "Matrices"] },
        { id: "statistics", name: "Statistics & Probability", subtopics: ["Data Collection", "Averages & Measures of Spread", "Cumulative Frequency", "Histograms", "Probability", "Tree Diagrams", "Venn Diagrams"] },
        { id: "sets", name: "Sets", subtopics: ["Set Notation", "Venn Diagrams", "Union & Intersection", "Complement", "Subsets", "Problem Solving with Sets"] },
      ],
    },
    biology: {
      name: "Biology",
      topics: [
        { id: "classification", name: "Classification & Diversity", subtopics: ["Characteristics of Living Organisms", "Binomial Naming System", "Vertebrate Classification", "Invertebrate Classification", "Dichotomous Keys"] },
        { id: "cellStructure", name: "Cell Structure & Organisation", subtopics: ["Animal & Plant Cells", "Cell Diagrams", "Cell Membrane, Nucleus & Cytoplasm", "Cell Wall, Chloroplasts & Vacuole", "Specialised Cells", "Tissues, Organs & Organ Systems", "Magnification Calculations"] },
        { id: "movement", name: "Movement In & Out of Cells", subtopics: ["Diffusion", "Osmosis", "Active Transport", "Water Potential"] },
        { id: "enzymes", name: "Enzymes", subtopics: ["Catalysts & Biological Catalysts", "Lock & Key Hypothesis", "Effect of Temperature on Enzymes", "Effect of pH on Enzymes", "Uses of Enzymes"] },
      ],
    },
    physics: {
      name: "Physics",
      topics: [
        { id: "measurement", name: "Measurements & Units", subtopics: ["SI Units", "Length & Time Measurement", "Scalars & Vectors", "Speed, Velocity & Acceleration"] },
        { id: "mechanics", name: "Mechanics", subtopics: ["Motion Graphs", "Equations of Motion", "Free Fall", "Mass & Weight", "Density", "Forces & Newton's Laws", "Friction", "Moments & Turning Effects", "Centre of Gravity", "Momentum"] },
      ],
    },
    chemistry: {
      name: "Chemistry",
      topics: [
        { id: "states", name: "States of Matter", subtopics: ["Solids, Liquids & Gases", "Particle Theory", "Changes of State", "Diffusion", "Gas Laws"] },
        { id: "atoms", name: "Atomic Structure", subtopics: ["Atoms, Elements & Compounds", "Atomic Number & Mass Number", "Isotopes", "Electronic Configuration", "Periodic Table Structure"] },
      ],
    },
  };

  const result: { subjectKey: string; subjectName: string; topicId: string; topicName: string; subtopic: string }[] = [];
  for (const [key, subject] of Object.entries(subjects)) {
    for (const topic of subject.topics) {
      for (const subtopic of topic.subtopics) {
        result.push({ subjectKey: key, subjectName: subject.name, topicId: topic.id, topicName: topic.name, subtopic });
      }
    }
  }
  return result;
}
