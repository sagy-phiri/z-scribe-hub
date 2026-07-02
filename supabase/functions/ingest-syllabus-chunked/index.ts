// Chunked syllabus ingestion. Splits raw markdown into topic → subtopic → objective
// chunks stored in syllabus_ingest_chunks, then processes ONE pending chunk per invocation.
// Safe to call repeatedly (cron). Fully resumable.
//
// Actions:
//   { action: "seed", subject, subject_code?, exam_year?, source_filename?, raw_markdown, page_count? }
//     → creates syllabus_versions row + seeds topic-level chunks.
//   { action: "process", limit? }
//     → processes up to `limit` (default 1) pending chunks.
//   { action: "status", syllabus_version_id? }
//     → returns queue counts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const LOVABLE_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const MODEL = "google/gemini-2.5-flash";

async function callGemini(system: string, user: string): Promise<any> {
  const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": LOVABLE_KEY },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
    }),
  });
  if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  const t = d.choices?.[0]?.message?.content ?? "";
  try { return JSON.parse(t); } catch {
    const m = t.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
    throw new Error("bad JSON");
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

// Simple markdown topic splitter: uses `## ` or numbered "Topic N" or bold headings.
function splitTopics(md: string): { title: string; body: string }[] {
  const lines = md.split(/\r?\n/);
  const chunks: { title: string; body: string }[] = [];
  let current: { title: string; body: string } | null = null;
  const headingRe = /^(#{1,3}\s+.+|\d+\.\s+[A-Z].{3,}|\*\*[A-Z].{3,}\*\*)$/;
  for (const line of lines) {
    if (headingRe.test(line.trim()) && line.length < 140) {
      if (current) chunks.push(current);
      current = { title: line.replace(/[#*]+/g, "").trim(), body: "" };
    } else if (current) current.body += line + "\n";
  }
  if (current) chunks.push(current);
  return chunks.filter((c) => c.body.trim().length > 200);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json();
    const action = body.action ?? "process";

    // ---------- SEED ----------
    if (action === "seed") {
      if (!body.subject || !body.raw_markdown) return json(400, { error: "subject and raw_markdown required" });
      const { data: version, error: ve } = await admin.from("syllabus_versions").upsert({
        subject: body.subject,
        subject_code: body.subject_code ?? null,
        exam_year: body.exam_year ?? "2020",
        source_filename: body.source_filename ?? null,
        raw_markdown: body.raw_markdown,
        page_count: body.page_count ?? null,
        ingest_status: "chunking",
        ingest_error: null,
      }, { onConflict: "subject,exam_year" }).select().single();
      if (ve) throw ve;

      // clear old pending chunks for this version (allow resume of fresh upload)
      await admin.from("syllabus_ingest_chunks").delete().eq("syllabus_version_id", version.id);

      const topics = splitTopics(body.raw_markdown);
      const rows = topics.map((t, i) => ({
        syllabus_version_id: version.id,
        subject: body.subject,
        chunk_level: "topic",
        chunk_index: i,
        topic_name: t.title.slice(0, 200),
        topic_id: slug(t.title).slice(0, 80),
        raw_markdown: t.body.slice(0, 40000),
        status: "pending",
      }));
      if (rows.length) await admin.from("syllabus_ingest_chunks").insert(rows);
      return json(200, { ok: true, version_id: version.id, topic_chunks: rows.length });
    }

    // ---------- STATUS ----------
    if (action === "status") {
      const q = admin.from("syllabus_ingest_chunks").select("status, chunk_level", { count: "exact" });
      if (body.syllabus_version_id) q.eq("syllabus_version_id", body.syllabus_version_id);
      const { data } = await q;
      const counts: Record<string, number> = {};
      (data ?? []).forEach((r: any) => { const k = `${r.chunk_level}:${r.status}`; counts[k] = (counts[k] ?? 0) + 1; });
      return json(200, { ok: true, counts });
    }

    // ---------- PROCESS ----------
    const limit = Math.min(body.limit ?? 1, 3);
    const { data: chunks } = await admin.from("syllabus_ingest_chunks")
      .select("*").eq("status", "pending")
      .order("chunk_level", { ascending: true }) // topic < subtopic < objective alphabetically? no — order below
      .order("chunk_index", { ascending: true }).limit(limit);

    if (!chunks?.length) return json(200, { ok: true, processed: 0, message: "queue empty" });

    let done = 0, failed = 0;
    for (const c of chunks) {
      await admin.from("syllabus_ingest_chunks").update({
        status: "running", attempts: (c.attempts ?? 0) + 1, last_run_at: new Date().toISOString(),
      }).eq("id", c.id);

      try {
        if (c.chunk_level === "topic") {
          // Extract subtopics from topic markdown
          const sys = `You split an LGCSE syllabus topic into its subtopics. Reply JSON ONLY.`;
          const usr = `Topic: ${c.topic_name}\n\nSubject: ${c.subject}\n\nMarkdown:\n"""\n${c.raw_markdown}\n"""\n\nReturn: { "subtopics": [ { "subtopic": "name", "raw_markdown": "just the block that describes this subtopic" } ] }`;
          const parsed = await callGemini(sys, usr);
          const subs = Array.isArray(parsed?.subtopics) ? parsed.subtopics : [];
          const rows = subs.map((s: any, i: number) => ({
            syllabus_version_id: c.syllabus_version_id, subject: c.subject,
            chunk_level: "subtopic", chunk_index: i, parent_chunk_id: c.id,
            topic_id: c.topic_id, topic_name: c.topic_name,
            subtopic: String(s.subtopic ?? "").slice(0, 200),
            raw_markdown: String(s.raw_markdown ?? "").slice(0, 20000),
            status: "pending",
          })).filter((r: any) => r.subtopic && r.raw_markdown.length > 40);
          if (rows.length) await admin.from("syllabus_ingest_chunks").insert(rows);
          await admin.from("syllabus_ingest_chunks").update({ status: "done", completed_at: new Date().toISOString(), result: { subtopic_count: rows.length } }).eq("id", c.id);
          done++;
        } else if (c.chunk_level === "subtopic") {
          // Extract objectives from subtopic
          const sys = `You extract assessable LGCSE learning objectives. Reply JSON ONLY.`;
          const usr = `Subject: ${c.subject}\nTopic: ${c.topic_name}\nSubtopic: ${c.subtopic}\n\nMarkdown:\n"""\n${c.raw_markdown}\n"""\n\nReturn: { "objectives": [ { "objective_text": "...", "command_word": "define|state|describe|explain|calculate|etc", "skill_type": "recall|apply|evaluate|practical", "paper": "any", "tier": "core|supplement|both", "marks_weight": 1, "vocabulary": ["term"], "prerequisites": [], "notes": "" } ] }`;
          const parsed = await callGemini(sys, usr);
          const objs = Array.isArray(parsed?.objectives) ? parsed.objectives : [];
          const subjKey = c.subject.toLowerCase().replace(/\s+/g, "-");
          let inserted = 0;
          for (let i = 0; i < objs.length; i++) {
            const o = objs[i];
            const objText = String(o.objective_text ?? "").slice(0, 2000);
            if (!objText) continue;
            const code = `${subjKey}.${c.topic_id}.${slug(c.subtopic ?? "").slice(0, 40)}.${i + 1}`;
            const { data: cp } = await admin.from("syllabus_content_points").upsert({
              syllabus_version_id: c.syllabus_version_id,
              subject_key: subjKey, topic_id: c.topic_id, subtopic: c.subtopic,
              code, content_point_text: objText, sort_order: i + 1,
              objective_text: objText, command_word: o.command_word ?? null,
              skill_type: o.skill_type ?? null, paper: o.paper ?? null, tier: o.tier ?? null,
              marks_weight: Number.isFinite(o.marks_weight) ? o.marks_weight : 1,
              vocabulary: Array.isArray(o.vocabulary) ? o.vocabulary : [],
              prerequisites: Array.isArray(o.prerequisites) ? o.prerequisites : [],
              notes: (o.notes ?? "") + ` [topic:${c.topic_name}]`,
            }, { onConflict: "subject_key,code" }).select("id").single();
            if (cp) {
              // Queue a blueprint stage job
              await admin.from("question_generation_jobs").insert({
                content_point_id: cp.id, subject: c.subject, topic: c.topic_name,
                subtopic: c.subtopic, target_count: 1, stage: "blueprint", priority: 100,
              });
              inserted++;
            }
          }
          await admin.from("syllabus_ingest_chunks").update({ status: "done", completed_at: new Date().toISOString(), result: { objectives_inserted: inserted } }).eq("id", c.id);
          done++;
        } else {
          await admin.from("syllabus_ingest_chunks").update({ status: "skipped" }).eq("id", c.id);
        }
      } catch (e) {
        const err = (e as Error).message;
        const fatal = (c.attempts ?? 0) + 1 >= 3;
        await admin.from("syllabus_ingest_chunks").update({
          status: fatal ? "failed" : "pending", last_error: err,
        }).eq("id", c.id);
        failed++;
      }
    }

    // Mark version ingested when its queue empties
    const versionIds = [...new Set(chunks.map((c: any) => c.syllabus_version_id))];
    for (const vid of versionIds) {
      const { count } = await admin.from("syllabus_ingest_chunks").select("id", { count: "exact", head: true }).eq("syllabus_version_id", vid).eq("status", "pending");
      if ((count ?? 0) === 0) {
        await admin.from("syllabus_versions").update({ ingest_status: "ingested", ingested_at: new Date().toISOString() }).eq("id", vid);
      }
    }

    return json(200, { ok: true, processed: chunks.length, done, failed });
  } catch (e) {
    console.error(e);
    return json(200, { ok: false, error: (e as Error).message });
  }
});
