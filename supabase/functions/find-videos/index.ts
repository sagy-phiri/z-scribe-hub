import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { buildVideoCoverage, videoPlacementKey, videoSearchQueries, isPreferredVideoSource, remainingVideoSubtopics, matchesVideoSubtopic } from "./coverage.ts";

import { canRunAutonomous } from "../_shared/autonomy.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const norm = (v: string) => (v || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

async function searchYouTube(query: string): Promise<{ id: string; title: string }[]> {
  const res = await fetch(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=ZA`,
    { signal: AbortSignal.timeout(10000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36", "Accept-Language": "en" } },
  );
  if (!res.ok) return [];
  const html = await res.text();
  const out: { id: string; title: string }[] = [];
  const seen = new Set<string>();
  const re = /"videoRenderer":\{"videoId":"([\w-]{11})".*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(html)) && out.length < 8) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ id: m[1], title: JSON.parse(`"${m[2]}"`) });
  }
  return out;
}

async function oembed(id: string) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    return (await r.json()) as { title: string; author_name: string };
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Please sign in again." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey);
    const isService = auth === `Bearer ${serviceKey}`;
    if (!isService) {
      const { data: u } = await userClient.auth.getUser();
      if (!u?.user) return json({ error: "Please sign in again." }, 401);
      const { data: isAdmin } = await admin.rpc("is_super_admin", { _user_id: u.user.id });
      if (!isAdmin) return json({ error: "Only admins can add videos." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    let subjectKey: string = body.subject_key;
    if (body.action === "tick") {
      if (!(await canRunAutonomous(admin, "videos"))) return json({ added: 0, processed: [], remaining: 0, skipped: "paused" });
      // Autonomous mode: rotate to a random subject that has syllabus points, weighted to ones with few videos.
      const { data: pts } = await admin.from("syllabus_content_points").select("subject_key").eq("is_active", true).limit(5000);
      const { data: all } = await admin.from("subtopic_videos").select("subject_key").eq("is_active", true).limit(10000);
      const counts = buildVideoCoverage(pts ?? [], all ?? []);
      const sorted = [...counts.entries()].sort((a, b) => a[1] - b[1]).slice(0, 5);
      if (!sorted.length) return json({ added: 0, processed: [], remaining: 0 });
      subjectKey = sorted[Math.floor(Math.random() * sorted.length)][0];
      body.batch = 3;
    }
    if (!subjectKey) return json({ error: "Pick a subject first." }, 400);
    const subjectName: string = body.subject_name || subjectKey.replace(/([a-z])([A-Z])/g, "$1 $2");
    const perSubtopic = Math.min(Math.max(Number(body.per_subtopic) || 3, 1), 5);
    const batch = Math.min(Math.max(Number(body.batch) || 4, 1), 8);
    if (!subjectKey) return json({ error: "Pick a subject first." }, 400);

    const { data: points, error: pointsError } = await admin
      .from("syllabus_content_points")
      .select("topic_id, subtopic")
      .eq("subject_key", subjectKey)
      .eq("is_active", true)
      .limit(2000);
    const { data: vids, error: videosError } = await admin
      .from("subtopic_videos")
      .select("topic_id, subtopic, youtube_id, is_active, source")
      .eq("subject_key", subjectKey)
      .limit(10000);
    if (pointsError || videosError) throw pointsError || videosError;
    if (!points?.length) return json({ error: "This subject has no active syllabus subtopics yet. Add its syllabus before searching." }, 400);

    const have = new Map<string, number>();
    const usedIds = new Set<string>();
    for (const v of vids ?? []) {
      const placement = videoPlacementKey(v.topic_id, v.subtopic);
      usedIds.add(`${placement}|${v.youtube_id}`);
      if (!v.is_active || !isPreferredVideoSource(subjectKey, v.source || "")) continue;
      const k = `${norm(v.topic_id)}|${norm(v.subtopic)}`;
      have.set(k, (have.get(k) ?? 0) + 1);
    }
    const seen = new Set<string>();
    const needy: { topic_id: string; subtopic: string; count: number }[] = [];
    for (const p of points ?? []) {
      if (!p.subtopic || !p.topic_id) continue;
      const k = `${norm(p.topic_id)}|${norm(p.subtopic)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const c = have.get(k) ?? 0;
      if (c < perSubtopic) needy.push({ topic_id: p.topic_id, subtopic: p.subtopic, count: c });
    }
    needy.sort((a, b) => a.count - b.count);
    const excluded = new Set(Array.isArray(body.attempted) ? body.attempted : []);
    const work = needy.filter((w) => !excluded.has(videoPlacementKey(w.topic_id, w.subtopic))).slice(0, batch);

    let added = 0;
    const done: { subtopic: string; added: number; key: string; warning?: string }[] = [];
    for (const w of work) {
      const key = videoPlacementKey(w.topic_id, w.subtopic);
      let results: { id: string; title: string }[] = [];
      try {
        for (const query of videoSearchQueries(subjectKey, subjectName, w.topic_id, w.subtopic)) {
          results.push(...await searchYouTube(query));
        }
      } catch {
        done.push({ subtopic: w.subtopic, added: 0, key, warning: "YouTube search timed out; retry later." });
        continue;
      }
      let n = 0;
      for (const r of results) {
        if (w.count + n >= perSubtopic) break;
        if (usedIds.has(`${key}|${r.id}`)) continue;
        const meta = await oembed(r.id);
        if (!meta || !isPreferredVideoSource(subjectKey, meta.author_name || "")) continue;
        if (subjectKey === "mathematics" && !matchesVideoSubtopic(w.subtopic, meta.title || r.title)) continue;
        const { error } = await admin.from("subtopic_videos").insert({
          subject_key: subjectKey,
          topic_id: w.topic_id,
          subtopic: w.subtopic,
          title: meta.title || r.title,
          youtube_id: r.id,
          source: meta.author_name || "YouTube",
          label: n === 0 && w.count === 0 ? "Quick explanation" : "Worked examples",
          sort_order: 50 + w.count + n,
          is_active: true,
          last_verified_at: new Date().toISOString(),
        });
        if (error) throw error;
        usedIds.add(`${key}|${r.id}`); n++; added++;
      }
      done.push({ subtopic: w.subtopic, added: n, key });
    }
    const remaining = remainingVideoSubtopics(needy.map((w) => ({ count: w.count, added: done.find((d) => d.key === videoPlacementKey(w.topic_id, w.subtopic))?.added ?? 0 })), perSubtopic);
    return json({ subject: subjectKey, added, processed: done, remaining });
  } catch (e) {
    console.error("find-videos", e);
    return json({ error: "Video search failed. Please try again in a moment." }, 500);
  }
});
