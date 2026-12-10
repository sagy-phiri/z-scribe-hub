import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callJsonWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ALL_SUBJECT_KEYS = new Set([
  "mathematics", "biology", "physics", "chemistry", "englishLanguage", "accounting",
  "history", "geography", "agriculture", "businessStudies", "economics",
  "developmentStudies", "ict", "designTechnology", "fashionTextiles", "foodNutrition",
  "travelTourism", "sesotho", "lbse", "french", "LGCSE Physical Science (0181)",
]);

const minutes = (time: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const clock = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

function fallbackPlan(subjects: string[], weekdayStart: string, weekdayEnd: string, weekendStart: string, weekendEnd: string, length: number, weaknesses: Array<{ subject_key: string; subtopic: string }>) {
  const entries: any[] = [];
  const weighted = subjects.flatMap((subject) => {
    const weak = weaknesses.filter((w) => w.subject_key === subject).length;
    return Array.from({ length: weak > 0 ? 2 : 1 }, () => subject);
  });
  let previous = "";
  let cursor = 0;
  for (let day = 0; day <= 6 && entries.length < 12; day++) {
    const isWeekend = day === 0 || day === 6;
    const startText = isWeekend ? weekendStart : weekdayStart;
    const endText = isWeekend ? weekendEnd : weekdayEnd;
    const start = minutes(startText);
    const end = minutes(endText);
    if (start === null || end === null || end - start < length) continue;
    let sessionStart = start;
    while (sessionStart + length <= end && entries.length < 12) {
      const candidates = weighted.filter((subject) => subject !== previous);
      const subject = candidates[cursor % candidates.length] || subjects[cursor % subjects.length];
      if (!subject) break;
      const weakness = weaknesses.find((w) => w.subject_key === subject);
      entries.push({
        day_of_week: day,
        start_time: clock(sessionStart),
        end_time: clock(sessionStart + length),
        subject_key: subject,
        notes: weakness ? `${subject}: ${weakness.subtopic}` : `${subject}: revision`,
      });
      previous = subject;
      cursor++;
      sessionStart += length + 10;
    }
  }
  return entries;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Please sign in again." }), { status: 401, headers: corsHeaders });
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Please sign in again." }), { status: 401, headers: corsHeaders });

    const body = await req.json().catch(() => ({}));
    const { data: profile } = await supabase.from("profiles").select("selected_subjects,weekday_availability,weekend_availability,session_length,exam_start_date").eq("id", user.id).maybeSingle();
    const profileSubjects = Array.isArray(profile?.selected_subjects) ? profile.selected_subjects : [];
    const subjects = (Array.isArray(body.subjects) ? body.subjects : profileSubjects).filter((key: string) => ALL_SUBJECT_KEYS.has(key));
    if (!subjects.length) return new Response(JSON.stringify({ error: "Choose at least one subject in Settings first." }), { status: 400, headers: corsHeaders });

    const weekday = body.weekday || profile?.weekday_availability || { start: "15:00", end: "20:00" };
    const weekend = body.weekend || profile?.weekend_availability || { start: "08:00", end: "17:00" };
    const length = [30, 45, 60].includes(body.session_length) ? body.session_length : (profile?.session_length || 45);

    await supabase.from("profiles").update({
      selected_subjects: subjects,
      weekday_availability: weekday,
      weekend_availability: weekend,
      session_length: length,
      exam_start_date: body.exam_start_date || profile?.exam_start_date || null,
    }).eq("id", user.id);

    const { data: progress } = await supabase
      .from("student_progress")
      .select("subject_key,topic_id,subtopic,questions_attempted,questions_correct")
      .eq("user_id", user.id);
    const weaknesses = (progress || [])
      .filter((row: any) => row.questions_attempted > 0 && row.questions_correct / row.questions_attempted < 0.6)
      .filter((row: any) => subjects.includes(row.subject_key))
      .map((row: any) => ({ subject_key: row.subject_key, subtopic: row.subtopic }));

    let aiEntries: any[] = [];
    try {
      const parsed = await callJsonWithFallback(
        "Create a practical weekly study timetable for an LGCSE student.",
        `Student subjects: ${subjects.join(", ")}.
Weak subtopics: ${weaknesses.map((w) => `${w.subject_key}: ${w.subtopic}`).join(", ") || "none identified"}.
Weekdays: ${weekday.start}-${weekday.end}. Weekends: ${weekend.start}-${weekend.end}. Session length: ${length} minutes.
Return {"entries":[{"day_of_week":1,"start_time":"16:00","end_time":"16:45","subject_key":"biology","notes":"Biology · Enzymes"}]}.
Only use listed subjects, valid 0-6 day numbers, and times inside the relevant availability window.`,
        { functionName: "generate-timetable", userId: user.id, apiKeyEnv: "OLLAMA_API_KEY_3" },
      );
      aiEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    } catch (error) {
      if (isCreditsExhaustedError(error)) return creditsExhaustedResponse(corsHeaders);
      console.warn("generate-timetable AI unavailable, using local planner", error);
    }

    const overlapFree: any[] = [];
    for (const entry of aiEntries) {
      if (!entry || !subjects.includes(entry.subject_key)) continue;
      const day = Number(entry.day_of_week);
      if (!Number.isInteger(day) || day < 0 || day > 6) continue;
      const start = minutes(entry.start_time);
      const end = minutes(entry.end_time);
      if (start === null || end === null || end <= start || end - start > length) continue;
      const isWeekend = day === 0 || day === 6;
      const window = isWeekend ? weekend : weekday;
      const windowStart = minutes(window.start);
      const windowEnd = minutes(window.end);
      if (windowStart === null || windowEnd === null || start < windowStart || end > windowEnd) continue;
      if (overlapFree.some((other) => other.day_of_week === day && start < minutes(other.end_time)! && end > minutes(other.start_time)!)) continue;
      overlapFree.push({ day_of_week: day, start_time: entry.start_time, end_time: entry.end_time, subject_key: entry.subject_key, notes: typeof entry.notes === "string" ? entry.notes.slice(0, 160) : null });
    }

    const entries = overlapFree.length >= 5
      ? overlapFree
      : fallbackPlan(subjects, weekday.start, weekday.end, weekend.start, weekend.end, length, weaknesses);
    const source = overlapFree.length >= 5 ? "ai" : "planner";

    const { data: count, error: replaceError } = await supabase.rpc("replace_timetable", { p_entries: entries });
    if (replaceError) throw replaceError;
    return new Response(JSON.stringify({ success: true, source, count: count ?? entries.length, entries }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("generate-timetable failed", error);
    return new Response(JSON.stringify({ error: "Couldn't plan your week. Your old timetable is unchanged." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
