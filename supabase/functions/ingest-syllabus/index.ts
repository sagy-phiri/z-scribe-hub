// Ingest an LGCSE syllabus: store raw markdown, then use Gemini to extract
// structured content points (topic → subtopic → objective → command word →
// vocabulary → skill → paper/tier) into syllabus_content_points.
//
// Body: { subject, subject_code, exam_year, source_filename, raw_markdown, page_count? }
// Returns: { version_id, inserted_points, skipped }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

interface Body {
  subject: string; subject_code?: string; exam_year?: string;
  source_filename?: string; raw_markdown: string; page_count?: number;
}

const LOVABLE_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const MODEL = "google/gemini-2.5-flash"; // cheap + supports big context

const SYSTEM = `You are an LGCSE (Examinations Council of Lesotho) curriculum
architect. Extract EVERY assessable learning objective from the syllabus text
into a strict JSON schema. Do not invent objectives — only what the text
states. Use the exact command word (define, state, describe, explain, outline,
identify, discuss, predict, calculate, determine, investigate, plan, evaluate,
compare, sketch, draw). Reply with VALID JSON ONLY, no markdown.`;

function buildUserPrompt(subject: string, md: string) {
  return `Subject: ${subject}

Extract structured learning objectives from the following LGCSE syllabus.

Return JSON exactly:
{
  "topics": [
    {
      "topic_id": "slug-of-topic",
      "topic_name": "Human readable topic",
      "subtopics": [
        {
          "subtopic": "Subtopic name",
          "objectives": [
            {
              "objective_text": "Verbatim or lightly-cleaned objective",
              "command_word": "define|state|describe|explain|outline|identify|discuss|predict|calculate|determine|investigate|plan|evaluate|compare|sketch|draw",
              "skill_type": "recall|apply|evaluate|practical",
              "paper": "Paper 1|Paper 2|Paper 3|any",
              "tier": "core|supplement|both",
              "marks_weight": 1,
              "vocabulary": ["term1","term2"],
              "prerequisites": ["earlier-subtopic-if-any"],
              "notes": "short teacher note or empty"
            }
          ]
        }
      ]
    }
  ]
}

Rules:
- topic_id is a lowercase slug (e.g. "cell-structure", "stoichiometry", "vectors").
- Include core AND supplement objectives.
- Skip pure administrative sections (Aims, Assessment scheme, Appendices about grade descriptors) — only extract syllabus/curriculum content.
- Cover the entire syllabus, not just the first pages.

SYLLABUS MARKDOWN:
"""
${md}
"""`;
}

async function callGemini(prompt: string): Promise<any> {
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": LOVABLE_KEY },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`gateway ${resp.status}: ${t.slice(0, 300)}`);
  }
  const data = await resp.json();
  const text = data.choices?.[0]?.message?.content ?? "";
  try { return JSON.parse(text); } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error("model did not return JSON");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = (await req.json()) as Body;
    if (!body?.subject || !body?.raw_markdown) return json(400, { error: "subject and raw_markdown required" });

    // 1) Upsert syllabus_versions
    const { data: version, error: ve } = await admin.from("syllabus_versions").upsert({
      subject: body.subject,
      subject_code: body.subject_code ?? null,
      exam_year: body.exam_year ?? "2020",
      source_filename: body.source_filename ?? null,
      raw_markdown: body.raw_markdown,
      page_count: body.page_count ?? null,
      ingest_status: "ingesting",
      ingest_error: null,
    }, { onConflict: "subject,exam_year" }).select().single();
    if (ve) throw ve;

    // 2) Ask Gemini to structure the syllabus
    let structured: any;
    try {
      structured = await callGemini(buildUserPrompt(body.subject, body.raw_markdown));
    } catch (e) {
      await admin.from("syllabus_versions").update({ ingest_status: "failed", ingest_error: (e as Error).message }).eq("id", version.id);
      return json(200, { ok: false, error: (e as Error).message });
    }

    const topics = Array.isArray(structured?.topics) ? structured.topics : [];
    let inserted = 0, jobs = 0;

    for (const t of topics) {
      const topicId = String(t.topic_id ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const topicName = String(t.topic_name ?? t.topic_id ?? "").trim();
      if (!topicId) continue;
      let idx = 0;
      for (const st of (t.subtopics ?? [])) {
        const sub = String(st.subtopic ?? "").trim();
        if (!sub) continue;
        for (const o of (st.objectives ?? [])) {
          idx++;
          const objText = String(o.objective_text ?? "").slice(0, 2000);
          if (!objText) continue;
          const subjKey = body.subject.toLowerCase().replace(/\s+/g, "-");
          const code = `${subjKey}.${topicId}.${sub.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,40)}.${idx}`;
          const row = {
            syllabus_version_id: version.id,
            subject_key: subjKey,
            topic_id: topicId,
            subtopic: sub,
            code,
            content_point_text: objText,
            sort_order: idx,
            objective_text: objText,
            command_word: o.command_word ?? null,
            skill_type: o.skill_type ?? null,
            paper: o.paper ?? null,
            tier: o.tier ?? null,
            marks_weight: Number.isFinite(o.marks_weight) ? o.marks_weight : 1,
            vocabulary: Array.isArray(o.vocabulary) ? o.vocabulary : [],
            prerequisites: Array.isArray(o.prerequisites) ? o.prerequisites : [],
            notes: (o.notes ?? "") + (topicName && topicName !== topicId ? ` [topic:${topicName}]` : ""),
          };
          const { data: cp, error: ce } = await admin.from("syllabus_content_points")
            .upsert(row, { onConflict: "subject_key,code" })
            .select("id").single();
          if (ce) { console.warn("cp insert", ce.message); continue; }
          inserted++;
          await admin.from("question_generation_jobs").insert({
            content_point_id: cp.id,
            subject: body.subject,
            topic: topicName,
            subtopic: sub,
            target_count: 3,
          });
          jobs++;
        }
      }
    }

    await admin.from("syllabus_versions").update({
      ingest_status: "ingested",
      ingested_at: new Date().toISOString(),
    }).eq("id", version.id);

    return json(200, { ok: true, version_id: version.id, topics: topics.length, inserted_points: inserted, jobs_queued: jobs });
  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
