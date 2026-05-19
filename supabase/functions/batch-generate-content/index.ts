/// <reference lib="deno.ns" />

// Batch generate summaries / questions / visuals for a subject.
// Body:
// {
//   subject: "Biology",
//   subject_key: "biology",
//   job_type: "summaries" | "questions" | "visuals",
//   regenerate?: boolean,
//   subtopics?: [{ topic: string, subtopic: string }],
//   limit?: number,
//   offset?: number
// }

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type JobType = "summaries" | "questions" | "visuals";

type TargetSubtopic = {
  topic: string;
  subtopic: string;
};

type SubjectMap = Record<
  string,
  {
    name: string;
    topics: {
      id: string;
      name: string;
      subtopics: string[];
    }[];
  }
>;

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

const SUBJECTS: SubjectMap = {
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
      {
        id: "animalNutrition",
        name: "Animal Nutrition",
        subtopics: [
          "Balanced Diet",
          "Food Tests",
          "Human Digestive System",
          "Mechanical Digestion",
          "Chemical Digestion",
          "Absorption in the Small Intestine",
          "Assimilation",
        ],
      },
      {
        id: "plantNutrition",
        name: "Plant Nutrition",
        subtopics: [
          "Photosynthesis Equation",
          "Leaf Structure",
          "Chlorophyll and Chloroplasts",
          "Limiting Factors of Photosynthesis",
          "Mineral Requirements in Plants",
        ],
      },
      {
        id: "transportPlants",
        name: "Transport in Plants",
        subtopics: [
          "Xylem",
          "Phloem",
          "Transpiration",
          "Translocation",
          "Root Hair Cells",
          "Factors Affecting Transpiration",
        ],
      },
      {
        id: "transportHumans",
        name: "Transport in Humans",
        subtopics: [
          "Heart Structure",
          "Blood Vessels",
          "Blood Components",
          "Double Circulation",
          "Coronary Heart Disease",
        ],
      },
      {
        id: "respiration",
        name: "Breathing, Gas Exchange & Respiration",
        subtopics: [
          "Gas Exchange Surface",
          "Breathing Mechanism",
          "Aerobic Respiration",
          "Anaerobic Respiration",
          "Oxygen Debt",
        ],
      },
      {
        id: "excretion",
        name: "Excretion in Humans",
        subtopics: ["Excretion", "Kidney Structure", "Nephron", "Urea Formation", "Dialysis"],
      },
      {
        id: "coordination",
        name: "Coordination & Response",
        subtopics: ["Nervous System", "Reflex Arc", "Sense Organs", "Hormones", "Plant Tropisms"],
      },
      {
        id: "homeostasis",
        name: "Homeostasis",
        subtopics: ["Homeostasis", "Temperature Regulation", "Blood Glucose Regulation", "Negative Feedback"],
      },
      {
        id: "reproduction",
        name: "Reproduction",
        subtopics: [
          "Asexual Reproduction",
          "Sexual Reproduction",
          "Male Reproductive System",
          "Female Reproductive System",
          "Menstrual Cycle",
          "Fertilisation",
          "Pregnancy",
          "STIs",
        ],
      },
      {
        id: "inheritance",
        name: "Inheritance",
        subtopics: [
          "DNA, Genes and Chromosomes",
          "Mitosis",
          "Meiosis",
          "Monohybrid Inheritance",
          "Sex Determination",
          "Variation",
          "Natural Selection",
        ],
      },
      {
        id: "ecology",
        name: "Ecology",
        subtopics: [
          "Ecosystems",
          "Food Chains and Food Webs",
          "Energy Flow",
          "Carbon Cycle",
          "Nitrogen Cycle",
          "Population Growth",
          "Human Influences on Ecosystems",
          "Conservation",
        ],
      },
    ],
  },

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
    ],
  },

  physics: {
    name: "Physics",
    topics: [
      {
        id: "measurement",
        name: "Measurements & Units",
        subtopics: ["SI Units", "Length & Time Measurement", "Scalars & Vectors", "Speed, Velocity & Acceleration"],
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
        subtopics: ["Solids, Liquids & Gases", "Particle Theory", "Changes of State", "Diffusion", "Gas Laws"],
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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json(500, {
        success: false,
        error: "Missing Supabase env vars. Required: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.",
      });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json(401, { success: false, error: "Unauthorized" });
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return json(401, { success: false, error: "Unauthorized" });
    }

    const userEmail = user.email?.toLowerCase() || "";

    const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

    const isAdmin =
      userEmail === SUPER_ADMIN_EMAIL || profile?.role === "super_admin" || profile?.role === "content_editor";

    if (!isAdmin) {
      return json(403, {
        success: false,
        error: "Super admin or content editor only",
        email: userEmail,
        role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const subjectRaw = body.subject_key || body.subjectKey || body.subject;
    const jobType = body.job_type || body.jobType;
    const regenerate = Boolean(body.regenerate ?? body.forceRegenerate ?? false);
    const offset = Math.max(Number(body.offset ?? 0), 0);
    const limit = clamp(Number(body.limit ?? body.batchSize ?? 3), 1, 5);
    const providedSubs = Array.isArray(body.subtopics) ? body.subtopics : null;

    if (!subjectRaw || !jobType) {
      return json(400, {
        success: false,
        error: "subject/subject_key and job_type are required. job_type must be summaries, questions, or visuals.",
      });
    }

    if (!["summaries", "questions", "visuals"].includes(jobType)) {
      return json(400, {
        success: false,
        error: "Invalid job_type. Use summaries, questions, or visuals.",
      });
    }

    const subjectKey = normalizeSubjectKey(String(subjectRaw));
    const subjectName = SUBJECTS[subjectKey]?.name || String(subjectRaw);

    const targets =
      providedSubs && providedSubs.length > 0
        ? normalizeProvidedSubtopics(providedSubs)
        : await getSubtopics(admin, subjectKey, subjectName);

    if (targets.length === 0) {
      return json(200, {
        success: false,
        queued: 0,
        error:
          "No subtopics found. Add this subject to SUBJECTS in the Edge Function or pass subtopics in the request body.",
      });
    }

    const batch = targets.slice(offset, offset + limit);

    if (batch.length === 0) {
      return json(200, {
        success: true,
        done: true,
        total: targets.length,
        offset,
        nextOffset: offset,
        message: "No more items to process.",
      });
    }

    const { data: job, error: jobErr } = await admin
      .from("batch_generation_jobs")
      .insert({
        job_type: jobType,
        subject: subjectName,
        status: "running",
        total_count: targets.length,
        generated_count: 0,
        skipped_count: 0,
        failed_count: 0,
        created_by: user.id,
        options: {
          regenerate,
          offset,
          limit,
          subjectKey,
        },
      })
      .select()
      .single();

    if (jobErr) {
      return json(500, {
        success: false,
        error: `Could not create batch job: ${jobErr.message}`,
      });
    }

    let generated = 0;
    let skipped = 0;
    let failed = 0;

    const results: Array<{
      topic: string;
      subtopic: string;
      status: "generated" | "skipped" | "failed";
      result_id?: string;
      error?: string;
      provider?: string;
    }> = [];

    for (const target of batch) {
      const itemType = jobType === "summaries" ? "summary" : jobType === "questions" ? "question" : "visual";

      const { data: itemRow } = await admin
        .from("batch_generation_items")
        .insert({
          job_id: job.id,
          subject: subjectName,
          topic: target.topic,
          subtopic: target.subtopic,
          item_type: itemType,
          status: "running",
        })
        .select()
        .single();

      try {
        let result: { id: string; provider: string; skipped?: boolean } | null = null;

        if (jobType === "summaries") {
          result = await generateSummary({
            admin,
            subject: subjectName,
            topic: target.topic,
            subtopic: target.subtopic,
            userId: user.id,
            regenerate,
          });
        }

        if (jobType === "questions") {
          result = await generateQuestions({
            admin,
            subject: subjectName,
            topic: target.topic,
            subtopic: target.subtopic,
            userId: user.id,
            regenerate,
          });
        }

        if (jobType === "visuals") {
          result = await generateVisual({
            admin,
            subject: subjectName,
            topic: target.topic,
            subtopic: target.subtopic,
            userId: user.id,
            regenerate,
          });
        }

        if (!result) {
          throw new Error("No generation result returned.");
        }

        if (result.skipped) {
          skipped++;
          await updateBatchItem(admin, itemRow?.id, "skipped", null, result.id);
          results.push({
            topic: target.topic,
            subtopic: target.subtopic,
            status: "skipped",
            result_id: result.id,
            provider: result.provider,
          });
        } else {
          generated++;
          await updateBatchItem(admin, itemRow?.id, "generated", null, result.id);
          results.push({
            topic: target.topic,
            subtopic: target.subtopic,
            status: "generated",
            result_id: result.id,
            provider: result.provider,
          });
        }
      } catch (e) {
        failed++;
        const message = e instanceof Error ? e.message : "Unknown generation error";

        await updateBatchItem(admin, itemRow?.id, "failed", message, null);

        results.push({
          topic: target.topic,
          subtopic: target.subtopic,
          status: "failed",
          error: message,
        });
      }

      await admin
        .from("batch_generation_jobs")
        .update({
          generated_count: generated,
          skipped_count: skipped,
          failed_count: failed,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    }

    const nextOffset = offset + limit;
    const done = nextOffset >= targets.length;

    await admin
      .from("batch_generation_jobs")
      .update({
        status: done ? "completed" : "paused",
        generated_count: generated,
        skipped_count: skipped,
        failed_count: failed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);

    return json(200, {
      success: true,
      job_id: job.id,
      job_type: jobType,
      subject: subjectName,
      total: targets.length,
      processed: batch.length,
      generated,
      skipped,
      failed,
      offset,
      nextOffset,
      done,
      regenerate,
      results,
      message: done ? "Batch completed." : "Batch paused safely. Call again with nextOffset to continue.",
    });
  } catch (e) {
    return json(500, {
      success: false,
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});

async function generateSummary(args: {
  admin: any;
  subject: string;
  topic: string;
  subtopic: string;
  userId: string;
  regenerate: boolean;
}) {
  const { admin, subject, topic, subtopic, userId, regenerate } = args;

  const { data: existing } = await admin
    .from("zscribe_summaries")
    .select("id")
    .eq("subject", subject)
    .eq("topic", topic)
    .eq("subtopic", subtopic)
    .maybeSingle();

  if (existing && !regenerate) {
    return { id: existing.id, provider: "database", skipped: true };
  }

  const prompt = `
Create a full interactive Z-Scribe summary.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Return ONLY valid JSON. No markdown outside JSON.

JSON structure:
{
  "title": "string",
  "hook": "string",
  "big_idea": "string",
  "simple_explanation": ["short section 1", "short section 2", "short section 3"],
  "key_definitions": [{"term": "string", "definition": "string"}],
  "real_life_uses": ["string"],
  "career_connections": [{"career": "string", "why_it_matters": "string"}],
  "exam_keywords": ["string"],
  "say_this_not_that": [{"dont_write": "string", "write_this": "string", "why_it_scores": "string"}],
  "common_traps": ["string"],
  "memory_tricks": ["string"],
  "active_recall": [{"question": "string", "answer": "string"}],
  "mini_practice": [{"question": "string", "marks": 2, "answer": "string", "marking_points": ["string"]}],
  "quick_recap": ["string"],
  "listen_script": "natural audio script"
}

Rules:
- Original Z-Scribe wording.
- Syllabus-aligned.
- Exam-focused.
- Interesting, not boring.
- Do not copy ECoL wording directly.
`;

  const out = await callRouter(prompt, "batch-summary", userId);
  const parsed = safeJsonParse(out.text);

  const row = {
    subject,
    topic,
    subtopic,
    title: parsed.title || `${subtopic} Summary`,
    hook: parsed.hook || "",
    big_idea: parsed.big_idea || "",
    simple_explanation: parsed.simple_explanation || [],
    key_definitions: parsed.key_definitions || [],
    real_life_uses: parsed.real_life_uses || [],
    career_connections: parsed.career_connections || [],
    exam_keywords: parsed.exam_keywords || [],
    say_this_not_that: parsed.say_this_not_that || [],
    common_traps: parsed.common_traps || [],
    memory_tricks: parsed.memory_tricks || [],
    active_recall: parsed.active_recall || [],
    mini_practice: parsed.mini_practice || [],
    quick_recap: parsed.quick_recap || [],
    listen_script: parsed.listen_script || "",
    status: "needs_review",
    generated_by_provider: out.provider,
    generated_by_model: out.model || null,
    created_by: userId,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from("zscribe_summaries")
    .upsert(row, { onConflict: "subject,topic,subtopic" })
    .select("id")
    .single();

  if (error) {
    throw new Error(`Summary save failed: ${error.message}`);
  }

  return { id: data.id, provider: out.provider };
}

async function generateQuestions(args: {
  admin: any;
  subject: string;
  topic: string;
  subtopic: string;
  userId: string;
  regenerate: boolean;
}) {
  const { admin, subject, topic, subtopic, userId, regenerate } = args;

  const { data: existing } = await admin
    .from("zscribe_questions")
    .select("id")
    .eq("subject", subject)
    .eq("topic", topic)
    .eq("subtopic", subtopic)
    .limit(1);

  if (existing && existing.length > 0 && !regenerate) {
    return { id: existing[0].id, provider: "database", skipped: true };
  }

  const prompt = `
Create 5 original Z-Scribe LGCSE exam-style questions.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Return ONLY valid JSON. No markdown outside JSON.

JSON structure:
{
  "questions": [
    {
      "question_title": "string",
      "question_text": "string",
      "question_type": "short_answer",
      "difficulty": "easy|medium|hard",
      "marks": 2,
      "model_answer": "string",
      "marking_points": ["string"],
      "accepted_keywords": ["string"],
      "rejected_phrases": ["string"],
      "common_mistakes": ["string"],
      "say_this_not_that": [{"dont_write": "string", "write_this": "string", "why_it_scores": "string"}],
      "exam_skill_tested": "string",
      "explanation": "string",
      "hint": "string"
    }
  ]
}

Rules:
- Do not copy ECoL past-paper questions.
- Use original exam-style questions.
- Make questions syllabus-aligned.
- Include marking points.
`;

  const out = await callRouter(prompt, "batch-questions", userId);
  const parsed = safeJsonParse(out.text);
  const questions = Array.isArray(parsed.questions) ? parsed.questions : [];

  if (questions.length === 0) {
    throw new Error("AI returned no questions.");
  }

  const rows = questions.map((q: any) => ({
    subject,
    topic,
    subtopic,
    question_title: q.question_title || `${subtopic} Question`,
    question_text: q.question_text || "",
    question_type: q.question_type || "short_answer",
    difficulty: q.difficulty || "medium",
    marks: Number(q.marks || 2),
    model_answer: q.model_answer || "",
    marking_points: q.marking_points || [],
    accepted_keywords: q.accepted_keywords || [],
    rejected_phrases: q.rejected_phrases || [],
    common_mistakes: q.common_mistakes || [],
    say_this_not_that: q.say_this_not_that || [],
    exam_skill_tested: q.exam_skill_tested || "",
    explanation: q.explanation || "",
    hint: q.hint || "",
    status: "needs_review",
    generated_by_provider: out.provider,
    generated_by_model: out.model || null,
    created_by: userId,
    updated_at: new Date().toISOString(),
  }));

  const { data, error } = await admin.from("zscribe_questions").insert(rows).select("id").limit(1);

  if (error) {
    throw new Error(`Questions save failed: ${error.message}`);
  }

  return { id: data?.[0]?.id || "questions-created", provider: out.provider };
}

async function generateVisual(args: {
  admin: any;
  subject: string;
  topic: string;
  subtopic: string;
  userId: string;
  regenerate: boolean;
}) {
  const { admin, subject, topic, subtopic, userId, regenerate } = args;

  const { data: existing } = await admin
    .from("zscribe_visuals")
    .select("id")
    .eq("subject", subject)
    .eq("topic", topic)
    .eq("subtopic", subtopic)
    .maybeSingle();

  if (existing && !regenerate) {
    return { id: existing.id, provider: "database", skipped: true };
  }

  const prompt = `
Create an educational SVG diagram for this subtopic.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Return ONLY valid JSON. No markdown outside JSON.

JSON structure:
{
  "title": "string",
  "description": "string",
  "visual_type": "svg_diagram",
  "svg_code": "<svg ...>...</svg>",
  "labels": [{"label": "string", "x": 0, "y": 0}]
}

SVG rules:
- Must be valid SVG.
- Use simple shapes.
- White/light background.
- Clear labels.
- Educational and scientifically accurate.
- No external images.
- No scripts.
- No copyrighted material.
`;

  const out = await callRouter(prompt, "batch-visuals", userId);
  const parsed = safeJsonParse(out.text);

  if (!parsed.svg_code || !String(parsed.svg_code).includes("<svg")) {
    throw new Error("AI returned no valid SVG code.");
  }

  const row = {
    subject,
    topic,
    subtopic,
    visual_type: parsed.visual_type || "svg_diagram",
    title: parsed.title || `${subtopic} Diagram`,
    description: parsed.description || "",
    svg_code: parsed.svg_code,
    labels: parsed.labels || [],
    status: "needs_review",
    generated_by_provider: out.provider,
    generated_by_model: out.model || null,
    created_by: userId,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from("zscribe_visuals")
    .upsert(row, { onConflict: "subject,topic,subtopic" })
    .select("id")
    .single();

  if (error) {
    throw new Error(`Visual save failed: ${error.message}`);
  }

  return { id: data.id, provider: out.provider };
}

async function callRouter(prompt: string, functionName: string, userId: string) {
  try {
    const out = await callWithFallback(
      [
        {
          role: "system",
          content:
            "You are Z-Scribe AI Router. Follow the user output format exactly. Return valid JSON when requested.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      { functionName, userId },
    );

    return out as { text: string; provider: string; model?: string };
  } catch (e) {
    if (isCreditsExhaustedError(e)) {
      throw new Error("AI credits/providers exhausted or unavailable. Check provider keys and ai-providers.ts.");
    }

    throw e;
  }
}

async function getSubtopics(admin: any, subjectKey: string, subjectName: string): Promise<TargetSubtopic[]> {
  const fromMap = SUBJECTS[subjectKey]?.topics.flatMap((topic) =>
    topic.subtopics.map((subtopic) => ({
      topic: topic.name,
      subtopic,
    })),
  );

  if (fromMap && fromMap.length > 0) return fromMap;

  const [a, b, c] = await Promise.all([
    admin.from("zscribe_summaries").select("topic, subtopic").eq("subject", subjectName),
    admin.from("zscribe_questions").select("topic, subtopic").eq("subject", subjectName),
    admin.from("zscribe_visuals").select("topic, subtopic").eq("subject", subjectName),
  ]);

  const set = new Map<string, TargetSubtopic>();

  [...(a.data ?? []), ...(b.data ?? []), ...(c.data ?? [])].forEach((r: any) => {
    if (!r.topic || !r.subtopic) return;
    set.set(`${r.topic}||${r.subtopic}`, {
      topic: r.topic,
      subtopic: r.subtopic,
    });
  });

  return Array.from(set.values());
}

function normalizeSubjectKey(value: string) {
  const lower = value.toLowerCase().trim();

  if (SUBJECTS[lower]) return lower;

  if (lower.includes("bio")) return "biology";
  if (lower.includes("math")) return "mathematics";
  if (lower.includes("phys")) return "physics";
  if (lower.includes("chem")) return "chemistry";

  return lower;
}

function normalizeProvidedSubtopics(value: any[]): TargetSubtopic[] {
  return value
    .map((item) => ({
      topic: String(item.topic || item.topicName || "").trim(),
      subtopic: String(item.subtopic || item.name || "").trim(),
    }))
    .filter((item) => item.topic && item.subtopic);
}

function safeJsonParse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("AI did not return valid JSON.");
    }

    try {
      return JSON.parse(match[0]);
    } catch {
      throw new Error("AI returned broken JSON.");
    }
  }
}

function updateBatchItem(
  admin: any,
  id: string | undefined,
  status: string,
  errorMessage: string | null,
  resultId: string | null,
) {
  if (!id) return Promise.resolve();

  return admin
    .from("batch_generation_items")
    .update({
      status,
      error_message: errorMessage,
      result_id: resultId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
    },
  });
}
