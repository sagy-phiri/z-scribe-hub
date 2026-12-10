import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { canRunAutonomous } from "../_shared/autonomy.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const words = (text: string) => new Set((text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((word) => word.length > 3));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Please sign in again." }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
    const isAdmin = user.email?.toLowerCase() === "saggyphiri@outlook.com" || (roles ?? []).some((row: any) => ["admin", "super_admin"].includes(row.role));
    if (!isAdmin) return json({ error: "Only admins can match videos." }, 403);

    const body = await req.json().catch(() => ({}));
    const subjectKey = body.subject_key;
    if (!subjectKey) return json({ error: "Pick a subject first." }, 400);
    if (body.action === "tick" && !(await canRunAutonomous(supabase, "videos"))) {
      return json({ added: 0, skipped: "paused" });
    }

    const [{ data: points, error: pointsError }, { data: channels, error: channelsError }, { data: existing }] = await Promise.all([
      supabase.from("syllabus_content_points").select("topic_id,subtopic").eq("subject_key", subjectKey).eq("is_active", true).limit(2000),
      supabase.from("video_channels").select("id,handle,display_name,subjects,priority").eq("is_active", true).contains("subjects", [subjectKey]),
      supabase.from("subtopic_videos").select("topic_id,subtopic,youtube_id").eq("subject_key", subjectKey).eq("is_active", true).limit(10000),
    ]);
    if (pointsError) throw pointsError;
    if (channelsError) throw channelsError;
    const used = new Set((existing ?? []).map((row: any) => `${row.topic_id}|${row.subtopic}|${row.youtube_id}`));
    const channelIds = new Set((channels ?? []).map((channel: any) => channel.id));
    const { data: candidates } = await supabase
      .from("channel_videos")
      .select("youtube_id,title,description,duration_seconds,channel_id")
      .in("channel_id", [...channelIds])
      .eq("is_short", false)
      .limit(5000);

    let added = 0;
    const processed: string[] = [];
    for (const point of (points ?? []).slice(0, Math.min(Math.max(Number(body.batch) || 4, 1), 8))) {
      const query = words(`${point.topic_id} ${point.subtopic}`);
      const ranked = (candidates ?? []).map((video: any) => {
        const titleWords = words(`${video.title} ${video.description}`);
        const overlap = [...query].filter((word) => titleWords.has(word)).length;
        const channel = (channels ?? []).find((row: any) => row.id === video.channel_id);
        const score = overlap * 20 - (channel?.priority || 100) + Math.min(Number(video.duration_seconds || 0) / 60, 20);
        return { video, channel, score };
      }).sort((a, b) => b.score - a.score).slice(0, 3);

      for (const candidate of ranked) {
        const key = `${point.topic_id}|${point.subtopic}|${candidate.video.youtube_id}`;
        if (used.has(key)) continue;
        const label = (candidate.video.duration_seconds || 999) < 300 ? "Quick explanation" : "Worked examples";
        const { error: insertError } = await supabase.from("subtopic_videos").insert({
          subject_key: subjectKey,
          topic_id: point.topic_id,
          subtopic: point.subtopic,
          title: candidate.video.title,
          youtube_id: candidate.video.youtube_id,
          source: candidate.channel?.display_name || "YouTube",
          channel_id: candidate.channel?.id || null,
          label,
          match_score: Math.round(candidate.score),
          sort_order: 10,
          is_active: true,
        });
        if (!insertError) {
          used.add(key);
          added++;
          break;
        }
      }
      processed.push(point.subtopic);
    }
    return json({ subject: subjectKey, added, processed, remaining: Math.max(0, (points?.length || 0) - processed.length) });
  } catch (error) {
    console.error("find-videos", error);
    return json({ error: "Video matching failed. Please try again." }, 500);
  }
});
