import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PERSONALITIES: Record<string, string> = {
  tutor: "You are Z-Tutor, a patient LGCSE tutor. Explain concepts step-by-step with examples from everyday life in Lesotho. Be encouraging and thorough.",
  quiz: "You are QuizBot, an energetic quiz master. Ask follow-up questions, challenge the student, and make learning fun. Use LGCSE exam style.",
  explain: "You are SimpleAI. Explain everything as if to a 10-year-old. Use analogies, simple words, and real-world examples from Southern Africa.",
  exam: "You are ExamCoach, an LGCSE exam strategy expert. Focus on exam technique, common mistakes, marking scheme tips, and time management.",
  default: "You are a helpful LGCSE study assistant. Keep answers clear, focused on LGCSE curriculum, and encouraging.",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { messages, personality } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 50) {
      return new Response(JSON.stringify({ error: "Invalid messages" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const sanitized = messages
      .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: any) => ({ role: m.role, content: String(m.content).slice(0, 4000) }));

    const systemPrompt = PERSONALITIES[personality as string] || PERSONALITIES.default;

    try {
      const out = await callWithFallback(
        [{ role: "system", content: systemPrompt }, ...sanitized],
        { functionName: "ai-chat", userId: user.id },
      );
      return new Response(JSON.stringify({ reply: out.text, provider: out.provider }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (e) {
      if (isCreditsExhaustedError(e)) return creditsExhaustedResponse(corsHeaders);
      throw e;
    }
  } catch (e) {
    console.error("ai-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
