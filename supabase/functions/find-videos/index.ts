import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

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
    { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36", "Accept-Language": "en" } },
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
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`);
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
      // Autonomous mode: rotate to a random subject that has syllabus points, weighted to ones with few videos.
      const { data: pts } = await admin.from("syllabus_content_points").select("subject_key").eq("is_active", true).limit(5000);
      const { data: all } = await admin.from("subtopic_videos").select("subject_key").limit(10000);
      const counts = new Map<string, number>();
      for (const p of pts ?? []) {
        const k = ["physics", "chemistry"].includes(p.subject_key) ? "physicalScience" : p.subject_key;
        if (!counts.has(k)) counts.set(k, 0);
      }
      for (const v of all ?? []) if (counts.has(v.subject_key)) counts.set(v.subject_key, counts.get(v.subject_key)! + 1);
      const sorted = [...counts.entries()].sort((a, b) => a[1] - b[1]).slice(0, 5);
      if (!sorted.length) return json({ added: 0, processed: [], remaining: 0 });
      subjectKey = sorted[Math.floor(Math.random() * sorted.length)][0];
      body.batch = 3;
    }
    const subjectName: string = body.subject_name || subjectKey.replace(/([a-z])([A-Z])/g, "$1 $2");
    const perSubtopic = Math.min(Math.max(Number(body.per_subtopic) || 3, 1), 5);
    const batch = Math.min(Math.max(Number(body.batch) || 4, 1), 8);
    if (!subjectKey) return json({ error: "Pick a subject first." }, 400);

    const keys = subjectKey === "physicalScience" ? ["physicalScience", "physics", "chemistry"] : [subjectKey];
    const { data: points } = await admin
      .from("syllabus_content_points")
      .select("topic_id, subtopic")
      .in("subject_key", keys)
      .eq("is_active", true)
      .limit(2000);
    const { data: vids } = await admin
      .from("subtopic_videos")
      .select("topic_id, subtopic, youtube_id")
      .eq("subject_key", subjectKey);

    const have = new Map<string, number>();
    const usedIds = new Set<string>();
    for (const v of vids ?? []) {
      usedIds.add(v.youtube_id);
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
    const work = needy.slice(0, batch);

    let added = 0;
    const done: { subtopic: string; added: number }[] = [];
    for (const w of work) {
      const results = await searchYouTube(`${subjectName} ${w.subtopic} IGCSE explained`);
      let n = 0;
      for (const r of results) {
        if (w.count + n >= perSubtopic) break;
        if (usedIds.has(r.id)) continue;
        const meta = await oembed(r.id);
        if (!meta) continue;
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
        if (!error) { usedIds.add(r.id); n++; added++; }
      }
      done.push({ subtopic: w.subtopic, added: n });
    }
    return json({ subject: subjectKey, added, processed: done, remaining: Math.max(needy.length - work.length, 0) });
  } catch (e) {
    console.error("find-videos", e);
    return json({ error: "Video search failed. Please try again in a moment." }, 500);
  }
});
