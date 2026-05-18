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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const userId = user.id;

    const { data: progress } = await supabase
      .from("student_progress")
      .select("*")
      .eq("user_id", userId);

    const weakAreas = (progress || [])
      .filter((p: any) => p.questions_attempted > 0 && (p.questions_correct / p.questions_attempted) < 0.6)
      .map((p: any) => p.subject_key);

    let parsed: any;
    try {
      parsed = await callJsonWithFallback(
        "You are a study planning expert for LGCSE students in Lesotho. Create practical, balanced weekly timetables.",
        `Create a weekly study timetable for an LGCSE student. Their weak areas are: ${weakAreas.join(", ") || "none identified yet"}. Schedule after-school study sessions (15:00-20:00 weekdays, 08:00-17:00 weekends). Include breaks. Prioritize weak areas.

Return JSON with EXACTLY this shape:
{ "entries": [ { "day_of_week": number (0=Sunday..6=Saturday), "start_time": "HH:MM", "end_time": "HH:MM", "subject_key": string, "notes": string } ] }`,
        { functionName: "generate-timetable", userId },
      );
    } catch (e) {
      if (isCreditsExhaustedError(e)) return creditsExhaustedResponse(corsHeaders);
      throw e;
    }
    const entries = parsed.entries || [];

    const subjectKeys = Object.keys(await import("../../src/data/subjects.ts").catch(() => ({})));
    const COLORS = ["#f97316", "#3b82f6", "#8b5cf6", "#10b981", "#ef4444", "#ec4899", "#06b6d4", "#eab308"];

    // Delete existing timetable
    await supabase.from("study_timetable").delete().eq("user_id", userId);

    // Insert new
    const validSubjects = ["mathematics", "biology", "physics", "chemistry", "englishLanguage", "accounting", "history", "geography", "agriculture", "businessStudies", "economics", "developmentStudies", "ict", "designTechnology", "fashionTextiles", "foodNutrition", "travelTourism", "sesotho", "lbse", "french"];
    
    const toInsert = entries.map((e: any, i: number) => {
      const subjectKey = validSubjects.includes(e.subject_key) ? e.subject_key : validSubjects[i % validSubjects.length];
      return {
        user_id: userId,
        day_of_week: e.day_of_week,
        start_time: e.start_time,
        end_time: e.end_time,
        subject_key: subjectKey,
        notes: e.notes || null,
        color: COLORS[validSubjects.indexOf(subjectKey) % COLORS.length],
      };
    });

    if (toInsert.length > 0) {
      await supabase.from("study_timetable").insert(toInsert);
    }

    return new Response(JSON.stringify({ success: true, count: toInsert.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
