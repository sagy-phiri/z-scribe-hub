/// <reference lib="deno.ns" />

// Admin-only: generate or regenerate Z-Scribe rich interactive summaries.
// Body:
// {
//   subject,
//   topic,
//   subtopic,
//   section?,               // optional: regenerate one section only
//   force?,                 // optional: regenerate full summary even if exists
//   custom_sections?,       // optional: manually pass custom sections to preserve/add
//   reset_custom_sections?  // optional: true to reset custom section placeholders
// }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, type ChatMsg } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) {
    try {
      return JSON.parse(m[1]);
    } catch {
      // continue
    }
  }

  const i = text.indexOf("{");
  const j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {
      // continue
    }
  }

  return null;
}

const FULL_SCHEMA = `{
  "title": "short student-friendly title",
  "hook": "1-2 sentence exciting opening that makes the student care",
  "big_idea": "one clear sentence summarising the whole subtopic",
  "simple_explanation": [
    { "heading": "short heading", "body": "2-4 sentence student-friendly explanation with key terms bolded using **term**" }
  ],
  "key_definitions": [
    { "term": "string", "definition": "short syllabus-aligned definition in original wording" }
  ],
  "formulas": [
    {
      "formula_name": "string",
      "formula": "string",
      "symbols_explained": [
        { "symbol": "string", "meaning": "string", "unit": "string or empty" }
      ],
      "units": "string or empty",
      "when_to_use": "string",
      "worked_example": {
        "question": "string",
        "steps": ["step 1", "step 2", "step 3"],
        "answer": "string"
      },
      "common_mistake": "string",
      "exam_tip": "string"
    }
  ],
  "pros_cons": {
    "enabled": false,
    "pros": ["short pro statement"],
    "cons": ["short con statement"]
  },
  "real_life_uses": [
    { "title": "string", "description": "1-2 sentence real-life scenario" }
  ],
  "career_connections": [
    { "career": "string", "why": "1 sentence why this subtopic matters in that career" }
  ],
  "exam_keywords": ["keyword1", "keyword2", "keyword3"],
  "say_this_not_that": [
    { "dont_say": "weak wording", "say_instead": "better exam wording", "why_it_scores": "1 sentence reason" }
  ],
  "common_mistakes": ["string"],
  "memory_tricks": [
    { "type": "mnemonic|analogy|story", "trick": "string", "explanation": "string" }
  ],
  "active_recall": [
    { "prompt": "short recall question", "answer": "concise model answer" }
  ],
  "mini_practice": [
    { "question": "exam-style question", "marks": 2, "model_answer": "string", "marking_points": ["string"] }
  ],
  "quick_recap": {
    "remember": ["3 short things"],
    "use_these_words": ["3-5 exam keywords"],
    "avoid": "1 mistake to avoid"
  },
  "exam_tips": ["string"],
  "quick_revision_checklist": ["string"],
  "syllabus_alignment_notes": "short LGCSE syllabus tie-in",
  "listen_script": "Clean spoken-word version of the whole summary. No bullets. No markdown. Natural narration. 200-400 words.",
  "read_time_minutes": 5,
  "difficulty_level": "easy|medium|hard"
}`;

const SECTION_SCHEMAS: Record<string, string> = {
  hook: `{ "hook": "..." }`,
  big_idea: `{ "big_idea": "..." }`,
  simple_explanation: `{ "simple_explanation": [{ "heading":"...", "body":"..." }] }`,
  key_definitions: `{ "key_definitions": [{ "term":"...", "definition":"..." }] }`,
  formulas: `{
      "formulas": [
        {
          "formula_name": "string",
          "formula": "string",
          "symbols_explained": [
            { "symbol": "string", "meaning": "string", "unit": "string or empty" }
          ],
          "units": "string or empty",
          "when_to_use": "string",
          "worked_example": {
            "question": "string",
            "steps": ["step 1", "step 2", "step 3"],
            "answer": "string"
          },
          "common_mistake": "string",
          "exam_tip": "string"
        }
      ]
    }`,
  pros_cons: `{ "pros_cons": { "enabled": false, "pros": ["..."], "cons": ["..."] } }`,
  real_life_uses: `{ "real_life_uses": [{ "title":"...", "description":"..." }] }`,
  career_connections: `{ "career_connections": [{ "career":"...", "why":"..." }] }`,
  exam_keywords: `{ "exam_keywords": ["..."] }`,
  say_this_not_that: `{ "say_this_not_that": [{ "dont_say":"...", "say_instead":"...", "why_it_scores":"..." }] }`,
  common_mistakes: `{ "common_mistakes": ["..."] }`,
  memory_tricks: `{ "memory_tricks": [{ "type":"mnemonic|analogy|story", "trick":"...", "explanation":"..." }] }`,
  active_recall: `{ "active_recall": [{ "prompt":"...", "answer":"..." }] }`,
  mini_practice: `{ "mini_practice": [{ "question":"...", "marks":2, "model_answer":"...", "marking_points":["..."] }] }`,
  quick_recap: `{ "quick_recap": { "remember":["..."], "use_these_words":["..."], "avoid":"..." } }`,
  exam_tips: `{ "exam_tips": ["..."] }`,
  quick_revision_checklist: `{ "quick_revision_checklist": ["..."] }`,
  syllabus_alignment_notes: `{ "syllabus_alignment_notes": "..." }`,
  listen_script: `{ "listen_script": "natural spoken narration 200-400 words" }`,
  custom_sections: `{ "custom_sections": [{ "id":"rethabile_advice", "title":"Rethabile's advice", "content":"", "placeholder":"Add your personal advice here", "icon":"star", "order":1, "is_empty":true }] }`,
};

function defaultCustomSections() {
  return [
    {
      id: "rethabile_advice",
      title: "Rethabile's advice",
      content: "",
      placeholder: "Add your own advice, personal strategy, or lesson you learnt about this subtopic.",
      icon: "star",
      order: 1,
      is_empty: true,
    },
    {
      id: "teacher_note",
      title: "Teacher note",
      content: "",
      placeholder: "Add a teacher explanation, classroom warning, or extra note here.",
      icon: "chalkboard",
      order: 2,
      is_empty: true,
    },
    {
      id: "my_example",
      title: "My example",
      content: "",
      placeholder: "Add your own example, local example, or explanation that students will understand.",
      icon: "lightbulb",
      order: 3,
      is_empty: true,
    },
  ];
}

function buildMessages(subject: string, topic: string, subtopic: string, section?: string): ChatMsg[] {
  const system = `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor and exam writer.

Write ORIGINAL Z-Scribe content.
Never copy ECoL past-paper wording verbatim.
Definitions may be syllabus-faithful, but wording must be original unless the app owner has licensed exact wording.

Tone:
Warm, exciting, guiding the student.
Use short blocks, no long paragraphs.

Formula rule:
If this subtopic needs formulas, equations, units, calculations, symbolic rules, balanced word equations, scientific equations, or worked examples, include them.
If it does not need formulas, return "formulas": [].

Reply with VALID JSON ONLY.
No markdown fences.
No commentary outside JSON.`;

  if (section) {
    const schema = SECTION_SCHEMAS[section] || `{ "${section}": "..." }`;

    return [
      { role: "system", content: system },
      {
        role: "user",
        content: `Regenerate ONLY the "${section}" section of the Z-Scribe interactive summary.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Return JSON matching exactly:
${schema}

Important:
- If regenerating formulas, decide whether this subtopic needs formulas based on normal LGCSE syllabus expectations.
- If formulas are not needed, return { "formulas": [] }.
- If regenerating custom_sections, keep the content empty unless the admin specifically provides content later.`,
      },
    ];
  }

  return [
    { role: "system", content: system },
    {
      role: "user",
      content: `Create a full Z-Scribe INTERACTIVE summary.

Subject: ${subject}
Topic: ${topic}
Subtopic: ${subtopic}

Return JSON with EXACTLY these keys:
${FULL_SCHEMA}

Rules:
- 3-6 items per normal array section.
- "exam_keywords": 5-10 short keyword chips students must use.
- "say_this_not_that": at least 3 cards.
- "active_recall": 3-5 prompts.
- "mini_practice": 2-3 short exam-style questions.
- "memory_tricks": at least 2, preferably one mnemonic and one analogy.
- "listen_script": pure natural narration suitable for text-to-speech.
- "formulas": include only if useful for this subtopic.
- "pros_cons": set "enabled": true ONLY when the subtopic genuinely benefits from comparison (e.g. renewable energy, fertilizers, transplants, preservatives, transport methods, asexual vs sexual reproduction). Otherwise return { "enabled": false, "pros": [], "cons": [] }.
- For Biology, include word equations where useful, for example photosynthesis, respiration, magnification, BMI, transpiration rate, energy flow calculations, or genetics ratios if relevant.
- For Physics, Chemistry and Mathematics, include formulas wherever relevant.
- Original wording.
- Exam-focused.
- Make it FUN to read.
- Do not generate content for "custom_sections"; those must be empty placeholders controlled by admin.`,
    },
  ];
}

function cleanString(value: unknown) {
  return String(value || "").trim();
}

function ensureArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function normalizeCustomSections(value: unknown) {
  if (!Array.isArray(value)) return defaultCustomSections();

  const cleaned = value
    .filter((item) => item && typeof item === "object")
    .map((item: any, index: number) => ({
      id:
        cleanString(item.id) ||
        cleanString(item.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "") ||
        `custom_section_${index + 1}`,
      title: cleanString(item.title) || `Custom section ${index + 1}`,
      content: typeof item.content === "string" ? item.content : "",
      placeholder: cleanString(item.placeholder) || "Add your own extra explanation, advice, or note here.",
      icon: cleanString(item.icon) || "sparkles",
      order: Number(item.order || index + 1),
      is_empty: typeof item.content === "string" ? item.content.trim().length === 0 : true,
    }));

  return cleaned.length > 0 ? cleaned : defaultCustomSections();
}

function mergeCustomSections(existing: unknown, incoming: unknown) {
  const existingSections = normalizeCustomSections(existing);
  const incomingSections = Array.isArray(incoming) ? normalizeCustomSections(incoming) : [];

  if (incomingSections.length === 0) return existingSections;

  const map = new Map<string, any>();

  for (const section of existingSections) {
    map.set(section.id, section);
  }

  for (const section of incomingSections) {
    map.set(section.id, {
      ...map.get(section.id),
      ...section,
      is_empty: !section.content || section.content.trim().length === 0,
    });
  }

  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized" });
    }

    const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    const user = userData.user;
    const userId = user?.id;

    if (!userId) {
      return json(401, { error: "Unauthorized" });
    }

    const email = user.email?.toLowerCase() || "";

    const { data: profile } = await admin.from("profiles").select("role").eq("user_id", userId).maybeSingle();

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .in("role", ["admin", "super_admin", "content_editor", "summary_editor"])
      .limit(1);

    const isAdmin =
      email === SUPER_ADMIN_EMAIL ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "summary_editor" ||
      (roleRow ?? []).length > 0;

    if (!isAdmin) {
      return json(403, {
        error: "Admin only",
        email,
        profile_role: profile?.role || null,
      });
    }

    const body = await req.json().catch(() => ({}));

    const { subject, topic, subtopic, section, force, custom_sections, reset_custom_sections } = body as {
      subject?: string;
      topic?: string;
      subtopic?: string;
      section?: string;
      force?: boolean;
      custom_sections?: any[];
      reset_custom_sections?: boolean;
    };

    if (!subject || !topic || !subtopic) {
      return json(400, { error: "subject, topic, subtopic required" });
    }

    const cleanSubject = cleanString(subject);
    const cleanTopic = cleanString(topic);
    const cleanSubtopic = cleanString(subtopic);

    const { data: existing } = await admin
      .from("zscribe_summaries")
      .select("*")
      .eq("subject", cleanSubject)
      .eq("topic", cleanTopic)
      .eq("subtopic", cleanSubtopic)
      .maybeSingle();

    if (existing && !section && !force) {
      return json(200, { source: "db", summary: existing });
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    const priority: string[] | undefined = settings?.default_provider_priority ?? undefined;

    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((r: any) => {
      enabledMap.set(r.provider, r.enabled && (!r.cooldown_until || new Date(r.cooldown_until).getTime() < now));
    });

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    let chosen;

    try {
      chosen = await callWithFallback(buildMessages(cleanSubject, cleanTopic, cleanSubtopic, section), {
        priority,
        allowLovable,
        enabledMap,
        functionName: "generate-interactive-summary",
        userId,
        recordStatus: (provider, success, error) => {
          if (success) {
            admin.rpc("record_provider_success", { p_provider: provider }).then(() => {});
          } else {
            const msg = (error || "").toLowerCase();

            admin
              .rpc("record_provider_failure", {
                p_provider: provider,
                p_error: error || "error",
                p_rate_limited: msg.includes("429") || msg.includes("rate"),
                p_balance_issue: msg.includes("402") || msg.includes("balance") || msg.includes("credit"),
              })
              .then(() => {});
          }
        },
      });
    } catch (e) {
      return json(200, {
        error: "All AI providers are temporarily unavailable. Try again later.",
        code: "AI_UNAVAILABLE",
        details: e instanceof Error ? e.message : "unknown",
      });
    }

    const parsed = safeJSON(chosen.text);

    if (!parsed) {
      return json(200, {
        error: "AI returned an unparseable response. Try regenerating.",
        code: "AI_PARSE_ERROR",
        provider: chosen.provider,
        model: chosen.model,
      });
    }

    if (section) {
      if (!existing?.id) {
        return json(400, {
          error:
            "Cannot regenerate one section because this summary does not exist yet. Generate the full summary first.",
        });
      }

      const patch: Record<string, any> = {
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        status: "needs_review",
        updated_at: new Date().toISOString(),
      };

      if (section === "custom_sections") {
        patch.custom_sections = mergeCustomSections(existing.custom_sections, parsed.custom_sections);
      } else if (parsed[section] !== undefined) {
        patch[section] = parsed[section];
      }

      const { data: saved, error: saveErr } = await admin
        .from("zscribe_summaries")
        .update(patch)
        .eq("id", existing.id)
        .select()
        .maybeSingle();

      if (saveErr) {
        return json(500, { error: saveErr.message });
      }

      return json(200, {
        source: "ai",
        summary: saved,
        regenerated: section,
      });
    }

    const existingCustomSections = existing?.custom_sections;
    const finalCustomSections = reset_custom_sections
      ? defaultCustomSections()
      : custom_sections
        ? mergeCustomSections(existingCustomSections, custom_sections)
        : existingCustomSections
          ? normalizeCustomSections(existingCustomSections)
          : defaultCustomSections();

    const row = {
      subject: cleanSubject,
      topic: cleanTopic,
      subtopic: cleanSubtopic,
      title: parsed.title || cleanSubtopic,
      hook: parsed.hook || null,
      big_idea: parsed.big_idea || null,
      simple_explanation: ensureArray(parsed.simple_explanation),
      short_summary: parsed.big_idea || parsed.short_summary || "",
      key_definitions: ensureArray(parsed.key_definitions),
      formulas: ensureArray(parsed.formulas),
      pros_cons: parsed.pros_cons && typeof parsed.pros_cons === "object"
        ? {
            enabled: Boolean(parsed.pros_cons.enabled),
            pros: ensureArray(parsed.pros_cons.pros),
            cons: ensureArray(parsed.pros_cons.cons),
          }
        : { enabled: false, pros: [], cons: [] },
      real_life_uses: ensureArray(parsed.real_life_uses),
      career_connections: ensureArray(parsed.career_connections),
      exam_keywords: ensureArray(parsed.exam_keywords),
      say_this_not_that: ensureArray(parsed.say_this_not_that),
      common_mistakes: ensureArray(parsed.common_mistakes),
      memory_tricks: ensureArray(parsed.memory_tricks),
      active_recall: ensureArray(parsed.active_recall),
      mini_practice: ensureArray(parsed.mini_practice),
      quick_recap: parsed.quick_recap || {},
      exam_tips: ensureArray(parsed.exam_tips),
      must_know_points: ensureArray(parsed.must_know_points),
      quick_revision_checklist: ensureArray(parsed.quick_revision_checklist),
      syllabus_alignment_notes: parsed.syllabus_alignment_notes || null,
      listen_script: parsed.listen_script || null,
      read_time_minutes: parsed.read_time_minutes || 5,
      difficulty_level: parsed.difficulty_level || "medium",
      custom_sections: finalCustomSections,
      generated_by_provider: chosen.provider,
      generated_by_model: chosen.model,
      status: "needs_review",
      updated_at: new Date().toISOString(),
    };

    const { data: saved, error: upErr } = await admin
      .from("zscribe_summaries")
      .upsert(row, { onConflict: "subject,topic,subtopic" })
      .select()
      .maybeSingle();

    if (upErr) {
      return json(500, { error: upErr.message });
    }

    return json(200, { source: "ai", summary: saved });
  } catch (e) {
    console.error("generate-interactive-summary error", e);

    return json(500, {
      error: e instanceof Error ? e.message : "unknown",
    });
  }
});
