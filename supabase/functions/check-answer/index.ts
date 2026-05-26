import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) {
    try {
      return JSON.parse(m[1]);
    } catch {}
  }
  const i = text.indexOf("{"),
    j = text.lastIndexOf("}");
  if (i >= 0 && j > i) {
    try {
      return JSON.parse(text.slice(i, j + 1));
    } catch {}
  }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader)
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    const { questionId, studentAnswer } = await req.json();
    if (typeof questionId !== "string" || typeof studentAnswer !== "string" || studentAnswer.length > 5000) {
      return new Response(JSON.stringify({ error: "Invalid input" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: q, error: qErr } = await supabase
      .from("practice_questions")
      .select("question_text, marking_scheme, marks")
      .eq("id", questionId)
      .maybeSingle();
    if (qErr || !q) {
      return new Response(JSON.stringify({ error: "Question not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const maxMarks = Number(q.marks) || 0;

    // Use the multi-provider chain (user keys first, Lovable last)
    let result: any = null;
    try {
      const chosen = await callWithFallback([
        {
          role: "system",
          content:
            "You are an experienced LGCSE examiner marking student answers according to Cambridge marking schemes. Be fair but strict. Reply with VALID JSON ONLY, no markdown fences.",
        },
        {
          role: "user",
          content: `Question: ${q.question_text}
Marking Scheme: ${(q.marking_scheme || []).join("; ")}
Max Marks: ${maxMarks}
Student's Answer: ${studentAnswer}

Evaluate this answer and return JSON with EXACTLY these keys:
{ "pointsAwarded": number, "correct": boolean, "feedback": string, "improvementTips": string }`,
        },
      ]);
      result = safeJSON(chosen.text);
    } catch (e) {
      console.error("All providers failed:", e);
    }

    // Graceful local fallback so the student can keep working even with no AI
    if (!result || typeof result !== "object") {
      const ans = studentAnswer.toLowerCase();
      const keywords = (q.marking_scheme || []).flatMap((p: string) =>
        p
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length > 3),
      );
      const hits = keywords.length ? keywords.filter((k) => ans.includes(k)).length / keywords.length : 0;
      const pts = Math.round(hits * maxMarks);
      result = {
        pointsAwarded: pts,
        correct: pts >= maxMarks && maxMarks > 0,
        feedback: "Marked offline using keyword matching — AI graders are temporarily unavailable.",
        improvementTips: "Review the marking points and try to include the key terms.",
      };
    }

    let pts = Number(result.pointsAwarded) || 0;
    if (pts < 0) pts = 0;
    if (pts > maxMarks) pts = maxMarks;
    result.pointsAwarded = pts;
    result.correct = !!result.correct && pts >= maxMarks;
    result.maxMarks = maxMarks;

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
