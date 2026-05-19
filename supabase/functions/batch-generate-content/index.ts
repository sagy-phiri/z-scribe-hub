// Batch generate summaries / questions / visuals for a whole subject.
// Body: { subject, subject_key, job_type: "summaries"|"questions"|"visuals", regenerate?: boolean }
// Super admin only. Creates a job + items, then fires off the per-item generators in the background.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Minimal embedded subject map (mirrors src/data/subjects.ts subset).
// For unknown subjects we look up existing summaries to find subtopics.
const FALLBACK_SUBTOPICS: Record<string, { topic: string; subtopic: string }[]> = {};

async function getSubtopics(admin: any, subject: string): Promise<{ topic: string; subtopic: string }[]> {
  // Pull union of (topic, subtopic) seen in any existing zscribe table for this subject
  const [a, b, c] = await Promise.all([
    admin.from("zscribe_summaries").select("topic, subtopic").eq("subject", subject),
    admin.from("zscribe_questions").select("topic, subtopic").eq("subject", subject),
    admin.from("zscribe_visuals").select("topic, subtopic").eq("subject", subject),
  ]);
  const set = new Map<string, { topic: string; subtopic: string }>();
  [...(a.data ?? []), ...(b.data ?? []), ...(c.data ?? [])].forEach((r: any) => {
    set.set(`${r.topic}||${r.subtopic}`, { topic: r.topic, subtopic: r.subtopic });
  });
  return Array.from(set.values());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });
    const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    const userId = userData.user?.id;
    if (!userId) return json(401, { error: "Unauthorized" });

    const { data: superAdmin } = await admin.rpc("is_super_admin", { _user_id: userId });
    if (!superAdmin) return json(403, { error: "Super admin only" });

    const { subject, job_type, subtopics: providedSubs, regenerate } = await req.json();
    if (!subject || !job_type) return json(400, { error: "subject and job_type required" });

    const targets: { topic: string; subtopic: string }[] =
      providedSubs && providedSubs.length > 0 ? providedSubs : await getSubtopics(admin, subject);

    if (targets.length === 0) {
      return json(200, { error: "No subtopics found for this subject. Open Summary Studio and generate one summary first so the system knows the topic list.", queued: 0 });
    }

    const { data: job, error: jobErr } = await admin.from("batch_generation_jobs").insert({
      job_type, subject, status: "running",
      total_count: targets.length,
      created_by: userId,
      options: { regenerate: !!regenerate },
    }).select().single();
    if (jobErr) return json(500, { error: jobErr.message });

    const items = targets.map((t) => ({
      job_id: job.id, subject, topic: t.topic, subtopic: t.subtopic,
      item_type: job_type === "summaries" ? "summary" : job_type === "questions" ? "question" : "visual",
      status: "pending",
    }));
    await admin.from("batch_generation_items").insert(items);

    // Fire-and-forget: call the per-item generator for each. Run sequentially to avoid AI rate limits.
    const fnName =
      job_type === "summaries" ? "generate-interactive-summary"
      : job_type === "questions" ? "generate-questions"
      : null; // visuals not auto-generated yet — mark skipped

    (async () => {
      let done = 0, skipped = 0, failed = 0;
      for (const t of targets) {
        try {
          // Skip if exists & not regenerating
          if (job_type === "summaries" && !regenerate) {
            const { data: exists } = await admin.from("zscribe_summaries").select("id")
              .eq("subject", subject).eq("topic", t.topic).eq("subtopic", t.subtopic).maybeSingle();
            if (exists) { skipped++; await admin.from("batch_generation_items").update({ status: "skipped" }).match({ job_id: job.id, topic: t.topic, subtopic: t.subtopic }); continue; }
          }
          if (job_type === "visuals") {
            // No safe auto-visual generator yet — mark as skipped with a note.
            skipped++;
            await admin.from("batch_generation_items").update({ status: "skipped", error_message: "Use Summary Studio per-subtopic SVG editor." }).match({ job_id: job.id, topic: t.topic, subtopic: t.subtopic });
            continue;
          }
          if (!fnName) { skipped++; continue; }
          const res = await admin.functions.invoke(fnName, { body: { subject, topic: t.topic, subtopic: t.subtopic } });
          if (res.error) throw new Error(res.error.message ?? "fn error");
          done++;
          await admin.from("batch_generation_items").update({ status: "generated" }).match({ job_id: job.id, topic: t.topic, subtopic: t.subtopic });
        } catch (e) {
          failed++;
          await admin.from("batch_generation_items").update({ status: "failed", error_message: String(e).slice(0, 500) }).match({ job_id: job.id, topic: t.topic, subtopic: t.subtopic });
        }
        await admin.from("batch_generation_jobs").update({
          generated_count: done, skipped_count: skipped, failed_count: failed, updated_at: new Date().toISOString(),
        }).eq("id", job.id);
      }
      await admin.from("batch_generation_jobs").update({ status: "completed" }).eq("id", job.id);
    })();

    return json(200, { job_id: job.id, queued: targets.length });
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : "unknown" });
  }
});
