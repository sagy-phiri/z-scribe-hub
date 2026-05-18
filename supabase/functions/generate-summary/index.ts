import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { callWithFallback } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PROMPT_TYPE = "summary";
const FALLBACK_MSG = "This content is not available yet. Z-Scribe is preparing it. You can still practise questions, view other topics, or try again later.";
const LIMIT_MSG = "You've used today's AI help. You can still study saved summaries and practice questions.";

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { subject, topic, subtopic, learningStyle } = body;
    if (!subject || !topic || !subtopic) return json(400, { error: "Missing subject, topic, or subtopic" });

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    if (authHeader) {
      const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
      userId = userData.user?.id ?? null;
    }
    if (!userId) return json(200, { fallback: true, message: FALLBACK_MSG });

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (settings?.ai_enabled === false) return json(200, { fallback: true, message: FALLBACK_MSG });

    const inputHash = await sha256(`${subject}|${topic}|${subtopic}|${learningStyle || "mixed"}`);

    // Cache
    const { data: cached } = await admin.from("ai_cache").select("response")
      .eq("prompt_type", PROMPT_TYPE).eq("input_hash", inputHash).maybeSingle();
    if (cached?.response) return json(200, { ...(cached.response as any), cached: true });

    // Quota
    const today = new Date().toISOString().slice(0, 10);
    const dailyLimit = settings?.free_daily_text_limit ?? 15;
    const { data: usage } = await admin.from("ai_usage_daily").select("count").eq("user_id", userId).eq("usage_date", today).maybeSingle();
    if ((usage?.count ?? 0) >= dailyLimit) return json(200, { fallback: true, message: LIMIT_MSG });

    // Provider chain
    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled");
    const enabledMap = new Map((statusRows ?? []).map((r) => [r.provider, r.enabled as boolean]));
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const messages = [
      {
        role: "system",
        content: `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor writing comprehensive Z-Scribe study notes. The LGCSE follows the Cambridge IGCSE model.

RULES:
- Cover ALL content for this subtopic per the LGCSE/Cambridge IGCSE syllabus.
- Thorough but concise — ORIGINAL Z-Scribe wording (never copy past-paper text verbatim).
- Use bullet points (•) and emoji headings.
- For math/science: $...$ inline and $$...$$ block LaTeX.`,
      },
      {
        role: "user",
        content: `Create original Z-Scribe LGCSE study notes for "${subtopic}" (${topic}, ${subject}).

Use this structure:
🎯 Key Idea
📖 Definitions
📚 Detailed Notes
📊 Diagrams (emit image JSON blocks: \`\`\`{"type":"image","title":"...","prompt":"detailed >=20 words, clean flat textbook style, white background"}\`\`\`)
🔢 Important Formulas (if any)
🌟 Examples & Applications
💡 Exam Tips
✍️ Practice Questions (2 easy, 2 medium, 2 hard with [marks])

Be THOROUGH and STUDENT-FRIENDLY.`,
      },
    ];

    let result;
    try {
      result = await callWithFallback(messages, {
        priority: settings?.default_provider_priority ?? undefined,
        allowLovable, enabledMap,
        recordStatus: (provider, success, error) => {
          admin.from("ai_provider_status").update(
            success
              ? { last_success_at: new Date().toISOString() }
              : { last_error: error?.slice(0, 500) || "error", last_failure_at: new Date().toISOString() },
          ).eq("provider", provider).then(() => {});
        },
      });
    } catch (e) {
      console.error("all providers failed", e);
      return json(200, { fallback: true, message: FALLBACK_MSG });
    }

    const payload = { summary: result.text, provider: result.provider, model: result.model };

    await admin.from("ai_cache").upsert(
      { cache_key: `${PROMPT_TYPE}:${inputHash}`, prompt_type: PROMPT_TYPE, input_hash: inputHash, response: payload, user_id: userId },
      { onConflict: "prompt_type,input_hash" },
    );

    // Increment daily usage
    const { data: existing } = await admin.from("ai_usage_daily").select("id, count")
      .eq("user_id", userId).eq("usage_date", today).maybeSingle();
    if (existing) {
      await admin.from("ai_usage_daily").update({ count: existing.count + 1, updated_at: new Date().toISOString() }).eq("id", existing.id);
    } else {
      await admin.from("ai_usage_daily").insert({ user_id: userId, usage_date: today, count: 1 });
    }
    await admin.from("ai_usage").insert({
      user_id: userId, task_type: "summary", provider: result.provider, model: result.model,
      subject, topic, subtopic, estimated_tokens: Math.ceil(result.text.length / 4),
    });

    return json(200, payload);
  } catch (e) {
    console.error("error:", e);
    return json(200, { fallback: true, message: FALLBACK_MSG });
  }
});
