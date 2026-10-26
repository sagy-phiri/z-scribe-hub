import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes } = await userClient.auth.getUser();
    const user = userRes?.user;
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Admin role check
    const isOwner = (user.email || "").toLowerCase() === "saggyphiri@outlook.com";
    const { data: roleRows } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin", "content_editor", "visuals_editor"])
      .limit(1);
    if (!isOwner && (roleRows ?? []).length === 0) {
      return new Response(JSON.stringify({ error: "Forbidden - admin only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { ids } = (await req.json().catch(() => ({}))) as { ids?: string[] };

    let q = admin.from("subtopic_videos").select("id, youtube_id");
    if (Array.isArray(ids) && ids.length > 0) q = q.in("id", ids.slice(0, 50));
    q = q.order("last_verified_at", { nullsFirst: true }).order("id").limit(50);

    const { data: rows, error } = await q;
    if (error) throw error;

    const results: { id: string; youtube_id: string; ok: boolean; status: number }[] = [];

    // Limit concurrency
    const CHUNK = 8;
    for (let i = 0; i < (rows ?? []).length; i += CHUNK) {
      const chunk = (rows ?? []).slice(i, i + CHUNK);
      const checked = await Promise.all(
        chunk.map(async (r) => {
          try {
            const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(
              r.youtube_id,
            )}&format=json`;
            const resp = await fetch(url, { method: "GET", signal: AbortSignal.timeout(5000) });
            return { id: r.id, youtube_id: r.youtube_id, ok: resp.ok, status: resp.status };
          } catch {
            return { id: r.id, youtube_id: r.youtube_id, ok: false, status: 0 };
          }
        }),
      );
      results.push(...checked);
    }

    const now = new Date().toISOString();
    const okIds = results.filter((r) => r.ok).map((r) => r.id);
    const badIds = results.filter((r) => r.status === 404 || r.status === 410).map((r) => r.id);
    const retry = results.filter((r) => !r.ok && r.status !== 404 && r.status !== 410).length;

    if (okIds.length > 0) {
      const { error } = await admin
        .from("subtopic_videos")
        .update({ last_verified_at: now, is_active: true })
        .in("id", okIds);
      if (error) throw error;
    }
    if (badIds.length > 0) {
      const { error } = await admin
        .from("subtopic_videos")
        .update({ last_verified_at: now, is_active: false })
        .in("id", badIds);
      if (error) throw error;
    }

    return new Response(
      JSON.stringify({
        checked: results.length,
        ok: okIds.length,
        broken: badIds.length,
        retry,
        broken_items: results.filter((r) => !r.ok),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("verify-videos error", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
