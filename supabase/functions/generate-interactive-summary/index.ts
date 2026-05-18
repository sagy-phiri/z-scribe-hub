// Admin-only: generate or regenerate Z-Scribe rich interactive summaries.
// Body: { subject, topic, subtopic, section?, force? }
// If `section` is provided, regenerates only that single section and patches the row.
// Otherwise generates the full interactive summary.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, type ChatMsg } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function safeJSON(text: string): any | null {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1]); } catch {} }
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

const FULL_SCHEMA = `{
  "title": "short student-friendly title",
  "hook": "1-2 sentence exciting opening that makes the student care",
  "big_idea": "one clear sentence summarising the whole subtopic",
  "simple_explanation": [
    { "heading": "short heading", "body": "2-4 sentence student-friendly explanation with key terms bolded using **term**" }
  ],
  "key_definitions": [{ "term": "...", "definition": "short syllabus-aligned definition" }],
  "real_life_uses": [{ "title": "...", "description": "1-2 sentence real-life scenario" }],
  "career_connections": [{ "career": "...", "why": "1 sentence why this subtopic matters in that career" }],
  "exam_keywords": ["keyword1", "keyword2", "..."],
  "say_this_not_that": [
    { "dont_say": "...", "say_instead": "...", "why_it_scores": "1 sentence reason" }
  ],
  "common_mistakes": ["..."],
  "memory_tricks": [{ "type": "mnemonic|analogy|story", "trick": "...", "explanation": "..." }],
  "active_recall": [
    { "prompt": "short recall question", "answer": "concise model answer" }
  ],
  "mini_practice": [
    { "question": "exam-style question", "marks": 2, "model_answer": "...", "marking_points": ["..."] }
  ],
  "quick_recap": {
    "remember": ["3 short things"],
    "use_these_words": ["3-5 exam keywords"],
    "avoid": "1 mistake to avoid"
  },
  "exam_tips": ["..."],
  "quick_revision_checklist": ["..."],
  "syllabus_alignment_notes": "short LGCSE syllabus tie-in",
  "listen_script": "Clean spoken-word version of the whole summary (no bullets, no markdown, natural narration, 200-400 words)",
  "read_time_minutes": 5,
  "difficulty_level": "easy|medium|hard"
}`;

const SECTION_SCHEMAS: Record<string, string> = {
  hook: `{ "hook": "..." }`,
  big_idea: `{ "big_idea": "..." }`,
  simple_explanation: `{ "simple_explanation": [{ "heading":"...", "body":"..." }] }`,
  key_definitions: `{ "key_definitions": [{ "term":"...", "definition":"..." }] }`,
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
  listen_script: `{ "listen_script": "natural spoken narration 200-400 words" }`,
};

function buildMessages(subject: string, topic: string, subtopic: string, section?: string): ChatMsg[] {
  const system = `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor and exam writer.
Write ORIGINAL Z-Scribe content — never copy ECoL past-paper wording verbatim (definitions may be syllabus-faithful).
Tone: warm, exciting, guiding the student ("Look at this", "Remember this"). Short blocks, no long paragraphs.
Reply with VALID JSON ONLY (no markdown fences, no commentary).`;

  if (section) {
    const schema = SECTION_SCHEMAS[section] || `{ "${section}": "..." }`;
    return [
      { role: "system", content: system },
      { role: "user", content: `Regenerate ONLY the "${section}" section of the Z-Scribe interactive summary for subtopic "${subtopic}" (topic: ${topic}, subject: ${subject}). Return JSON matching exactly: ${schema}` },
    ];
  }

  return [
    { role: "system", content: system },
    { role: "user", content: `Create a full Z-Scribe INTERACTIVE summary for subtopic "${subtopic}" (topic: ${topic}, subject: ${subject}).

Return JSON with EXACTLY these keys:
${FULL_SCHEMA}

Rules:
- 3-6 items per array section.
- "exam_keywords": 5-10 short keyword chips students must use.
- "say_this_not_that": at least 3 cards.
- "active_recall": 3-5 prompts.
- "mini_practice": 2-3 short exam-style questions.
- "memory_tricks": at least 2 (mnemonic + analogy).
- "listen_script": pure natural narration suitable for text-to-speech — no markdown, no bullets, no "click here".
- Original wording. Exam-focused. Make it FUN to read.` },
  ];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // Auth + admin gate
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });
    const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    const userId = userData.user?.id;
    if (!userId) return json(401, { error: "Unauthorized" });
    const { data: roleRow } = await admin.from("user_roles")
      .select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!roleRow) return json(403, { error: "Admin only" });

    const body = await req.json().catch(() => ({}));
    const { subject, topic, subtopic, section, force } = body as {
      subject?: string; topic?: string; subtopic?: string; section?: string; force?: boolean;
    };
    if (!subject || !topic || !subtopic) return json(400, { error: "subject, topic, subtopic required" });

    // Existing row (if any)
    const { data: existing } = await admin.from("zscribe_summaries").select("*")
      .eq("subject", subject).eq("topic", topic).eq("subtopic", subtopic).maybeSingle();

    if (existing && !section && !force) {
      return json(200, { source: "db", summary: existing });
    }

    // Provider chain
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
      chosen = await callWithFallback(buildMessages(subject, topic, subtopic, section), {
        priority, allowLovable, enabledMap,
        functionName: "generate-interactive-summary", userId,
        recordStatus: (provider, success, error) => {
          if (success) admin.rpc("record_provider_success", { p_provider: provider }).then(() => {});
          else {
            const msg = (error || "").toLowerCase();
            admin.rpc("record_provider_failure", {
              p_provider: provider, p_error: error || "error",
              p_rate_limited: msg.includes("429") || msg.includes("rate"),
              p_balance_issue: msg.includes("402") || msg.includes("balance") || msg.includes("credit"),
            }).then(() => {});
          }
        },
      });
    } catch (e) {
      return json(200, { error: "All AI providers are temporarily unavailable. Try again later.", code: "AI_UNAVAILABLE" });
    }

    const parsed = safeJSON(chosen.text);
    if (!parsed) return json(200, { error: "AI returned an unparseable response. Try regenerating.", code: "AI_PARSE_ERROR" });

    if (section) {
      // Patch single field
      const patch: Record<string, any> = {
        generated_by_provider: chosen.provider,
        generated_by_model: chosen.model,
        status: "needs_review",
      };
      if (parsed[section] !== undefined) patch[section] = parsed[section];
      const { data: saved } = await admin.from("zscribe_summaries").update(patch)
        .eq("id", existing?.id).select().maybeSingle();
      return json(200, { source: "ai", summary: saved, regenerated: section });
    }

    // Full insert/update
    const row = {
      subject, topic, subtopic,
      title: parsed.title || subtopic,
      hook: parsed.hook || null,
      big_idea: parsed.big_idea || null,
      simple_explanation: parsed.simple_explanation || [],
      short_summary: parsed.big_idea || parsed.short_summary || "",
      key_definitions: parsed.key_definitions || [],
      real_life_uses: parsed.real_life_uses || [],
      career_connections: parsed.career_connections || [],
      exam_keywords: parsed.exam_keywords || [],
      say_this_not_that: parsed.say_this_not_that || [],
      common_mistakes: parsed.common_mistakes || [],
      memory_tricks: parsed.memory_tricks || [],
      active_recall: parsed.active_recall || [],
      mini_practice: parsed.mini_practice || [],
      quick_recap: parsed.quick_recap || {},
      exam_tips: parsed.exam_tips || [],
      must_know_points: parsed.must_know_points || [],
      quick_revision_checklist: parsed.quick_revision_checklist || [],
      syllabus_alignment_notes: parsed.syllabus_alignment_notes || null,
      listen_script: parsed.listen_script || null,
      read_time_minutes: parsed.read_time_minutes || 5,
      difficulty_level: parsed.difficulty_level || "medium",
      generated_by_provider: chosen.provider,
      generated_by_model: chosen.model,
      status: "needs_review",
    };

    const { data: saved, error: upErr } = await admin.from("zscribe_summaries")
      .upsert(row, { onConflict: "subject,topic,subtopic" })
      .select().maybeSingle();

    if (upErr) return json(500, { error: upErr.message });
    return json(200, { source: "ai", summary: saved });
  } catch (e) {
    console.error("generate-interactive-summary error", e);
    return json(500, { error: e instanceof Error ? e.message : "unknown" });
  }
});
