import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type SubtopicItem = {
  subjectKey: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  subtopic: string;
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Unauthorized: missing auth header" }, 401);
    }

    const authClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: { Authorization: authHeader },
        },
      }
    );

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized: invalid user" }, 401);
    }

    const userEmail = user.email?.toLowerCase() || "";

    const { data: profile } = await authClient
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const isSuperAdmin =
      userEmail === "saggyphiri@outlook.com" ||
      profile?.role === "super_admin";

    if (!isSuperAdmin) {
      return jsonResponse(
        {
          error: "Forbidden: super admin only",
          email: userEmail,
          role: profile?.role || null,
        },
        403
      );
    }

    const body = await req.json().catch(() => ({}));

    const batchSize = Number(body.batchSize ?? 2);
    const offset = Number(body.offset ?? 0);
    const subjectFilter = body.subjectKey || body.subject || null;

    const availableProviders = getAvailableProviders();

    if (availableProviders.length === 0) {
      return jsonResponse(
        {
          error:
            "No AI provider API keys configured. Add GEMINI_API_KEY, QWEN_API_KEY, or LOVABLE_API_KEY.",
        },
        500
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let allSubtopics = getAllSubtopics();

    if (subjectFilter) {
      allSubtopics = allSubtopics.filter(
        (item) =>
          item.subjectKey.toLowerCase() ===
          String(subjectFilter).toLowerCase()
      );
    }

    const batch = allSubtopics.slice(offset, offset + batchSize);

    if (batch.length === 0) {
      return jsonResponse({
        done: true,
        total: allSubtopics.length,
        generated: 0,
        skipped: 0,
        failed: 0,
        nextOffset: offset,
        message: "No more subtopics to process.",
      });
    }

    let generated = 0;
    let skipped = 0;
    let failed = 0;

    const results: Array<{
      subjectKey: string;
      topicId: string;
      subtopic: string;
      status: "generated" | "skipped" | "failed";
      provider?: string;
      error?: string;
    }> = [];

    for (const item of batch) {
      try {
        const { data: existing, error: existingError } = await supabase
          .from("study_summaries")
          .select("id")
          .eq("subject_key", item.subjectKey)
          .eq("topic_id", item.topicId)
          .eq("subtopic", item.subtopic)
          .maybeSingle();

        if (existingError) {
          throw new Error(
            `Database check failed for ${item.subtopic}: ${existingError.message}`
          );
        }

        if (existing) {
          skipped++;
          results.push({
            subjectKey: item.subjectKey,
            topicId: item.topicId,
            subtopic: item.subtopic,
            status: "skipped",
          });
          continue;
        }

        const { summary, provider } = await generateSummaryWithFallback(item);

        if (!summary || summary.trim().length === 0) {
          throw new Error("AI returned an empty summary.");
        }

        const { error: upsertError } = await supabase
          .from("study_summaries")
          .upsert(
            {
              subject_key: item.subjectKey,
              topic_id: item.topicId,
              subtopic: item.subtopic,
              summary,
            },
            {
              onConflict: "subject_key,topic_id,subtopic",
            }
          );

        if (upsertError) {
          throw new Error(
            `Failed to save summary for ${item.subtopic}: ${upsertError.message}`
          );
        }

        generated++;
        results.push({
          subjectKey: item.subjectKey,
          topicId: item.topicId,
          subtopic: item.subtopic,
          status: "generated",
          provider,
        });

        await delay(400);
      } catch (error) {
        failed++;

        const message =
          error instanceof Error ? error.message : "Unknown generation error";

        console.error(`Error processing ${item.subtopic}:`, message);

        results.push({
          subjectKey: item.subjectKey,
          topicId: item.topicId,
          subtopic: item.subtopic,
          status: "failed",
          error: message,
        });

        continue;
      }
    }

    const nextOffset = offset + batchSize;
    const done = nextOffset >= allSubtopics.length;

    return jsonResponse({
      done,
      total: allSubtopics.length,
      batchSize,
      offset,
      nextOffset,
      generated,
      skipped,
      failed,
      providersAvailable: availableProviders,
      results,
    });
  } catch (error) {
    console.error("Bulk summary function error:", error);

    return jsonResponse(
      {
        error: error instanceof Error ? error.message : "Unknown error",
      },
      500
    );
  }
});

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getAvailableProviders() {
  const providers: string[] = [];

  if (Deno.env.get("GEMINI_API_KEY")) providers.push("gemini");
  if (Deno.env.get("QWEN_API_KEY")) providers.push("qwen");
  if (Deno.env.get("LOVABLE_API_KEY")) providers.push("lovable");

  return providers;
}

async function generateSummaryWithFallback(item: SubtopicItem) {
  const prompt = buildSummaryPrompt(item);

  const providers = [
    {
      name: "gemini",
      enabled: !!Deno.env.get("GEMINI_API_KEY"),
      call: () => callGemini(prompt),
    },
    {
      name: "qwen",
      enabled: !!Deno.env.get("QWEN_API_KEY"),
      call: () => callQwen(prompt),
    },
    {
      name: "lovable",
      enabled: !!Deno.env.get("LOVABLE_API_KEY"),
      call: () => callLovable(prompt),
    },
  ];

  const errors: string[] = [];

  for (const provider of providers) {
    if (!provider.enabled) {
      errors.push(`${provider.name}: missing API key`);
      continue;
    }

    try {
      const result = await provider.call();

      if (result && result.trim().length > 0) {
        return {
          summary: result.trim(),
          provider: provider.name,
        };
      }

      errors.push(`${provider.name}: empty response`);
    } catch (error) {
      errors.push(
        `${provider.name}: ${
          error instanceof Error ? error.message : "unknown error"
        }`
      );
    }
  }

  throw new Error(`All AI providers failed: ${errors.join(" | ")}`);
}

function buildSummaryPrompt(item: SubtopicItem) {
  return `
Create a powerful interactive Z-Scribe study summary for:

Subject: ${item.subjectName}
Topic: ${item.topicName}
Subtopic: ${item.subtopic}

Audience:
LGCSE students in Lesotho.

Tone:
Clear, exciting, student-friendly, exam-focused, and not boring.

Very important:
- Do not copy official ECoL wording directly.
- Use original Z-Scribe wording.
- Make it syllabus-aligned.
- Make it useful for revision and exam preparation.
- Make it feel like a smart study coach, not a textbook.

Use this exact structure:

🎯 Hook
Write a short opening that makes the student care about this subtopic.

🧠 Big Idea
Write one powerful sentence explaining the main idea of the subtopic.

📚 Simple Explanation
Explain the subtopic in short, clear sections. Use simple language and examples.

🔑 Words You Must Know
List the most important terms and define them clearly in original wording.

🔢 Formulas / Equations
Only include this section if the subtopic needs formulas, equations, or calculations.
For each formula include:
- formula
- what each symbol means
- units
- when to use it
- common mistake
- one worked example

👀 Visual Learning
Describe the best diagram, flowchart, graph, labelled diagram, or animation for this subtopic.
Make it specific enough that a developer/admin can create it later.

🌍 Where This Matters
Explain real-life uses of this subtopic.

💼 Career Connection
List careers where this subtopic matters and explain briefly why.

✅ Words Examiners Want
List the exact key words/phrases students should use in exam answers.

🚫 Say This, Not That
Give direct correction cards.
Format:
Do not write: ...
Write this instead: ...
Why it scores marks: ...

⚠️ Don’t Lose Marks Here
List common traps as warnings.

🧩 Memory Trick
Give a simple memory trick, analogy, or mnemonic.

🧪 Prove You Understand
Give 3 short exam-style practice questions.
For each question include:
- question
- marks
- answer
- marking points

🔥 If You Remember Nothing Else
End with 3 short points the student must remember.

Keep the answer organised and ready to display inside a study app.
`;
}

async function callGemini(prompt: string) {
  const apiKey = Deno.env.get("GEMINI_API_KEY");

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2200,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini failed ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function callQwen(prompt: string) {
  const apiKey = Deno.env.get("QWEN_API_KEY");

  if (!apiKey) {
    throw new Error("QWEN_API_KEY missing");
  }

  const response = await fetch(
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen-turbo",
        messages: [
          {
            role: "system",
            content:
              "You are an expert LGCSE tutor creating engaging, exam-focused Z-Scribe summaries for students.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 2200,
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Qwen failed ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  return data.choices?.[0]?.message?.content || "";
}

async function callLovable(prompt: string) {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");

  if (!apiKey) {
    throw new Error("LOVABLE_API_KEY missing");
  }

  const response = await fetch(
    "https://ai.gateway.lovable.dev/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          {
            role: "system",
            content:
              "You are an expert tutor creating study summaries for LGCSE students. Be clear, structured, engaging, and exam-focused.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Lovable AI failed ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  return data.choices?.[0]?.message?.content || "";
}

function getAllSubtopics() {
  const subjects: Record<
    string,
    {
      name: string;
      topics: { id: string; name: string; subtopics: string[] }[];
    }
  > = {
    mathematics: {
      name: "Mathematics",
      topics: [
        {
          id: "number",
          name: "Number",
          subtopics: [
            "Types of Number",
            "Squares & Cubes",
            "Directed Numbers",
            "Fractions, Decimals & Percentages",
            "Ordering",
            "Standard Form",
            "Ratio & Proportion",
            "Estimation & Limits of Accuracy",
          ],
        },
        {
          id: "algebra",
          name: "Algebra & Graphs",
          subtopics: [
            "Algebraic Expressions",
            "Equations",
            "Inequalities",
            "Sequences",
            "Simultaneous Equations",
            "Quadratic Equations",
            "Proportion",
            "Graphs of Functions",
            "Differentiation",
          ],
        },
        {
          id: "geometry",
          name: "Geometry",
          subtopics: [
            "Angles",
            "Properties of Shapes",
            "Symmetry",
            "Similarity & Congruence",
            "Constructions & Loci",
            "Circle Theorems",
            "Trigonometry",
            "Mensuration",
          ],
        },
        {
          id: "coordinate",
          name: "Coordinate Geometry",
          subtopics: [
            "Straight Line Graphs",
            "Gradient & Intercept",
            "Equations of Lines",
            "Parallel & Perpendicular Lines",
          ],
        },
        {
          id: "vectors",
          name: "Vectors & Transformations",
          subtopics: [
            "Vectors",
            "Column Vectors",
            "Translations",
            "Reflections",
            "Rotations",
            "Enlargements",
            "Combined Transformations",
            "Matrices",
          ],
        },
        {
          id: "statistics",
          name: "Statistics & Probability",
          subtopics: [
            "Data Collection",
            "Averages & Measures of Spread",
            "Cumulative Frequency",
            "Histograms",
            "Probability",
            "Tree Diagrams",
            "Venn Diagrams",
          ],
        },
        {
          id: "sets",
          name: "Sets",
          subtopics: [
            "Set Notation",
            "Venn Diagrams",
            "Union & Intersection",
            "Complement",
            "Subsets",
            "Problem Solving with Sets",
          ],
        },
      ],
    },

    biology: {
      name: "Biology",
      topics: [
        {
          id: "classification",
          name: "Classification & Diversity",
          subtopics: [
            "Characteristics of Living Organisms",
            "Binomial Naming System",
            "Vertebrate Classification",
            "Invertebrate Classification",
            "Dichotomous Keys",
          ],
        },
        {
          id: "cellStructure",
          name: "Cell Structure & Organisation",
          subtopics: [
            "Animal & Plant Cells",
            "Cell Diagrams",
            "Cell Membrane, Nucleus & Cytoplasm",
            "Cell Wall, Chloroplasts & Vacuole",
            "Specialised Cells",
            "Tissues, Organs & Organ Systems",
            "Magnification Calculations",
          ],
        },
        {
          id: "movement",
          name: "Movement In & Out of Cells",
          subtopics: ["Diffusion", "Osmosis", "Active Transport", "Water Potential"],
        },
        {
          id: "enzymes",
          name: "Enzymes",
          subtopics: [
            "Catalysts & Biological Catalysts",
            "Lock & Key Hypothesis",
            "Effect of Temperature on Enzymes",
            "Effect of pH on Enzymes",
            "Uses of Enzymes",
          ],
        },
      ],
    },

    physics: {
      name: "Physics",
      topics: [
        {
          id: "measurement",
          name: "Measurements & Units",
          subtopics: [
            "SI Units",
            "Length & Time Measurement",
            "Scalars & Vectors",
            "Speed, Velocity & Acceleration",
          ],
        },
        {
          id: "mechanics",
          name: "Mechanics",
          subtopics: [
            "Motion Graphs",
            "Equations of Motion",
            "Free Fall",
            "Mass & Weight",
            "Density",
            "Forces & Newton's Laws",
            "Friction",
            "Moments & Turning Effects",
            "Centre of Gravity",
            "Momentum",
          ],
        },
      ],
    },

    chemistry: {
      name: "Chemistry",
      topics: [
        {
          id: "states",
          name: "States of Matter",
          subtopics: [
            "Solids, Liquids & Gases",
            "Particle Theory",
            "Changes of State",
            "Diffusion",
            "Gas Laws",
          ],
        },
        {
          id: "atoms",
          name: "Atomic Structure",
          subtopics: [
            "Atoms, Elements & Compounds",
            "Atomic Number & Mass Number",
            "Isotopes",
            "Electronic Configuration",
            "Periodic Table Structure",
          ],
        },
      ],
    },
  };

  const result: SubtopicItem[] = [];

  for (const [key, subject] of Object.entries(subjects)) {
    for (const topic of subject.topics) {
      for (const subtopic of topic.subtopics) {
        result.push({
          subjectKey: key,
          subjectName: subject.name,
          topicId: topic.id,
          topicName: topic.name,
          subtopic,
        });
      }
    }
  }

  return result;
}