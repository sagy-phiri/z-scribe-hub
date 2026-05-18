import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callJsonWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await authClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { notes, subject, topic, subtopic } = await req.json();
    if (typeof notes !== "string" || notes.length > 10000) {
      return new Response(JSON.stringify({ error: "Invalid notes" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const systemPrompt = `You are an LGCSE study assistant. Analyze a student's notes on "${subtopic}" (${subject} > ${topic}) against the LGCSE/IGCSE curriculum. Identify missing concepts, misunderstandings, suggestions, and provide an improved version of the notes. Be encouraging but thorough. Simple, clear language for secondary students.

Return JSON with EXACTLY this shape:
{
  "missingConcepts": string[],
  "misunderstandings": string[],
  "suggestions": string[],
  "improvedNotes": string
}`;

    try {
      const result = await callJsonWithFallback(
        systemPrompt,
        `Here are my notes:\n\n${notes}`,
        { functionName: "analyze-notes", userId: user.id },
      );
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (e) {
      if (isCreditsExhaustedError(e)) return creditsExhaustedResponse(corsHeaders);
      throw e;
    }
  } catch (e) {
    console.error("analyze-notes error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
