import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    const apiKey = Deno.env.get("YOUTUBE_API_KEY");
    if (!apiKey) return new Response(JSON.stringify({ error: "Add a YouTube API key to sync channels." }), { status: 400, headers: corsHeaders });
    if (!auth) return new Response(JSON.stringify({ error: "Please sign in again." }), { status: 401, headers: corsHeaders });

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const userSupabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await userSupabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Please sign in again." }), { status: 401, headers: corsHeaders });
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id).limit(10);
    const isAdmin = user.email?.toLowerCase() === "saggyphiri@outlook.com" || (roles ?? []).some((row: any) => ["admin", "super_admin"].includes(row.role));
    if (!isAdmin) return new Response(JSON.stringify({ error: "Only admins can sync channels." }), { status: 403, headers: corsHeaders });

    const body = await req.json().catch(() => ({}));
    let query = supabase.from("video_channels").select("*").eq("is_active", true).order("priority");
    if (body.channel_id) query = query.eq("id", body.channel_id);
    const { data: channels, error: channelError } = await query;
    if (channelError) throw channelError;

    let saved = 0;
    for (const channel of channels ?? []) {
      const handle = channel.handle.replace(/^@/, "");
      const channelResponse = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id,contentDetails&forHandle=${encodeURIComponent(handle)}&key=${apiKey}`, { signal: AbortSignal.timeout(15000) });
      if (!channelResponse.ok) continue;
      const channelData = await channelResponse.json();
      const item = channelData.items?.[0];
      if (!item) continue;
      await supabase.from("video_channels").update({ channel_id: item.id, last_synced_at: new Date().toISOString() }).eq("id", channel.id);
      const uploads = item.contentDetails?.relatedPlaylists?.uploads;
      if (!uploads) continue;
      let pageToken: string | undefined;
      do {
        const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
        url.searchParams.set("part", "snippet,contentDetails");
        url.searchParams.set("playlistId", uploads);
        url.searchParams.set("maxResults", "50");
        url.searchParams.set("key", apiKey);
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) break;
        const data = await response.json();
        const rows = data.items ?? [];
        if (!rows.length) break;
        const ids = rows.map((row: any) => row.contentDetails?.videoId || row.snippet?.resourceId?.videoId).filter(Boolean);
        const durationResponse = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet&id=${ids.join(",")}&key=${apiKey}`, { signal: AbortSignal.timeout(15000) });
        const durationData = durationResponse.ok ? await durationResponse.json() : { items: [] };
        const durationMap = new Map((durationData.items ?? []).map((video: any) => [video.id, video]));
        let stop = false;
        for (const row of rows) {
          const youtubeId = row.contentDetails?.videoId || row.snippet?.resourceId?.videoId;
          if (!youtubeId) continue;
          const { data: existing } = await supabase.from("channel_videos").select("id").eq("youtube_id", youtubeId).maybeSingle();
          if (existing) {
            stop = true;
            continue;
          }
          const video = durationMap.get(youtubeId);
          const iso = video?.contentDetails?.duration || "";
          const match = iso.match(/P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
          const duration = ((Number(match?.[1] || 0) * 24 + Number(match?.[2] || 0)) * 60 + Number(match?.[3] || 0)) * 60 + Number(match?.[4] || 0);
          const isShort = duration > 0 && duration < 70;
          if (isShort) continue;
          const snippet = row.snippet || video?.snippet || {};
          const thumbnail = snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || null;
          const { error: insertError } = await supabase.from("channel_videos").insert({
            youtube_id: youtubeId,
            channel_id: channel.id,
            title: snippet.title || "YouTube video",
            description: snippet.description || "",
            published_at: snippet.publishedAt || row.contentDetails?.videoPublishedAt || null,
            duration_seconds: duration,
            thumbnail_url: thumbnail,
            is_short: isShort,
          });
          if (!insertError) saved++;
        }
        if (stop) break;
        pageToken = data.nextPageToken;
      } while (pageToken);
    }
    return new Response(JSON.stringify({ success: true, saved }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("sync-channel-videos", error);
    return new Response(JSON.stringify({ error: "Channel sync failed. Please try again." }), { status: 500, headers: corsHeaders });
  }
});
