import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DAILY_AI_LIMIT = 15;
const PROMPT_TYPE = "summary";

const FALLBACK_MSG = "AI help is temporarily unavailable. You can still continue studying — open stored summaries and practice questions.";
const LIMIT_MSG = "You've used today's AI help. You can still study summaries, practice questions, and review notes.";

async function sha256(s: string) {
  const data = new TextEncoder().encode(s);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    let body: { subject?: string; topic?: string; subtopic?: string; learningStyle?: string };
    try { body = await req.json(); } catch {
      return json(400, { error: "Invalid JSON in request body" });
    }
    const { subject, topic, subtopic, learningStyle } = body;
    if (!subject || !topic || !subtopic) return json(400, { error: "Missing subject, topic, or subtopic" });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    // Require authentication
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });
    const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    const userId: string | null = userData.user?.id ?? null;
    if (!userId) return json(401, { error: "Unauthorized" });

    const inputHash = await sha256(`${subject}|${topic}|${subtopic}|${learningStyle || "mixed"}`);

    // 1. Cache hit?
    const { data: cached } = await admin
      .from("ai_cache")
      .select("response")
      .eq("prompt_type", PROMPT_TYPE)
      .eq("input_hash", inputHash)
      .maybeSingle();
    if (cached?.response) {
      return json(200, { ...(cached.response as Record<string, unknown>), cached: true });
    }

    // 2. Daily limit
    if (userId) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: usage } = await admin
        .from("ai_usage_daily")
        .select("count")
        .eq("user_id", userId)
        .eq("usage_date", today)
        .maybeSingle();
      if ((usage?.count ?? 0) >= DAILY_AI_LIMIT) {
        return json(200, { fallback: true, message: LIMIT_MSG });
      }
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json(200, { fallback: true, message: FALLBACK_MSG });

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You are an expert LGCSE (Lesotho General Certificate of Secondary Education) tutor writing comprehensive study notes. The LGCSE follows the Cambridge IGCSE model.

RULES:
- Cover ALL content a student needs to know for this subtopic according to the LGCSE/Cambridge IGCSE syllabus.
- Be thorough but concise — original Z-Scribe wording (do not copy past-paper text verbatim).
- Use bullet points (•) and emoji headings.
- For math/science: use $...$ for inline and $$...$$ for block LaTeX.
- Include key definitions, formulas, processes, diagrams where useful.`,
          },
          {
            role: "user",
            content: `Create original Z-Scribe LGCSE study notes for "${subtopic}" (${topic}, ${subject}).

Use this structure:

🎯 Key Idea
📖 Definitions
📚 Detailed Notes
📊 Diagrams (emit image JSON blocks where useful: \`\`\`{"type":"image","title":"...","prompt":"detailed >=20 words, clean flat textbook style, white background"}\`\`\`)
🔢 Important Formulas (if any)
🌟 Examples & Applications
💡 Exam Tips
✍️ Practice Questions (2 easy, 2 medium, 2 hard with [marks])

Be THOROUGH and STUDENT-FRIENDLY.`,
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error("AI error", response.status);
      if (response.status === 429 || response.status === 402) {
        return json(200, { fallback: true, message: LIMIT_MSG });
      }
      return json(200, { fallback: true, message: FALLBACK_MSG });
    }

    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content || "";
    if (!summary) return json(200, { fallback: true, message: FALLBACK_MSG });

    const payload = { summary };

    // 3. Write cache
    await admin.from("ai_cache").upsert(
      { cache_key: `${PROMPT_TYPE}:${inputHash}`, prompt_type: PROMPT_TYPE, input_hash: inputHash, response: payload, user_id: userId },
      { onConflict: "prompt_type,input_hash" },
    );

    // 4. Increment daily usage
    if (userId) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: existing } = await admin
        .from("ai_usage_daily")
        .select("id, count")
        .eq("user_id", userId)
        .eq("usage_date", today)
        .maybeSingle();
      if (existing) {
        await admin.from("ai_usage_daily").update({ count: existing.count + 1, updated_at: new Date().toISOString() }).eq("id", existing.id);
      } else {
        await admin.from("ai_usage_daily").insert({ user_id: userId, usage_date: today, count: 1 });
      }
    }

    return json(200, payload);
  } catch (e) {
    console.error("Error:", e);
    return json(200, { fallback: true, message: FALLBACK_MSG });
  }
});
