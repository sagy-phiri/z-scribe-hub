/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callJsonWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type NotesAnalysisResult = {
  missingConcepts: string[];
  misunderstandings: string[];
  suggestions: string[];
  improvedNotes: string;
  provider?: string;
  model?: string;
  fallback?: boolean;
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function ensureStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => clean(item)).filter((item) => item.length > 0);
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
}

function normalizeAnalysisResult(raw: any): NotesAnalysisResult {
  return {
    missingConcepts: ensureStringArray(raw?.missingConcepts),
    misunderstandings: ensureStringArray(raw?.misunderstandings),
    suggestions: ensureStringArray(raw?.suggestions),
    improvedNotes:
      clean(raw?.improvedNotes) ||
      "I could not create a full improved version of your notes. Try adding more detail, key terms, examples, and definitions from the syllabus.",
    provider: raw?.provider,
    model: raw?.model,
    fallback: Boolean(raw?.fallback || false),
  };
}

function buildFallbackAnalysis(args: {
  notes: string;
  subject: string;
  topic: string;
  subtopic: string;
}): NotesAnalysisResult {
  const notes = args.notes.trim();

  const shortNotes = notes.length > 1200 ? `${notes.slice(0, 1200)}...` : notes;

  return {
    missingConcepts: [
      `Check whether your notes include the main definition or key idea for ${args.subtopic}.`,
      "Check whether you included important keywords that would earn marks in an exam.",
      "Check whether you included at least one example, diagram idea, formula, or real-life application where relevant.",
    ],
    misunderstandings: [
      "No AI provider was available to deeply check misconceptions, so review any confusing statements with your textbook, teacher, or syllabus.",
      "Watch for vague phrases like 'it happens', 'it changes', or 'it works' without explaining how or why.",
    ],
    suggestions: [
      "Rewrite your notes using short headings.",
      "Add exam keywords in bold or as a separate list.",
      "Add a short example after each important idea.",
      "End with 3 active-recall questions you can answer without looking.",
    ],
    improvedNotes: `Improved notes structure for ${args.subject} > ${args.topic} > ${args.subtopic}:

1. Main idea
Write the main idea of ${args.subtopic} in one clear sentence.

2. Key definition
Add the most important definition or meaning linked to this subtopic.

3. Key points
Turn your notes into short bullet points. Each bullet should contain one clear idea.

4. Exam keywords
List the words a marker would expect to see.

5. Example or application
Add one example showing where this idea is used or seen.

6. Common mistake
Write one mistake students often make and how to avoid it.

7. Quick recall
Create 3 questions from your notes and answer them without looking.

Original notes:
${shortNotes}`,
    provider: "local-fallback",
    model: "local-fallback",
    fallback: true,
  };
}

function buildSystemPrompt(args: { subject: string; topic: string; subtopic: string }) {
  return `
You are Z-Scribe Notes Analyzer.

You help LGCSE students improve their study notes.

Subject: ${args.subject || "Unknown subject"}
Topic: ${args.topic || "Unknown topic"}
Subtopic: ${args.subtopic || "Unknown subtopic"}

Your job:
Analyze the student's notes against normal LGCSE/IGCSE expectations.

Be:
- encouraging
- honest
- specific
- exam-focused
- simple enough for secondary students

Return ONLY valid JSON. No markdown. No explanation outside JSON.

JSON shape:
{
  "missingConcepts": ["string"],
  "misunderstandings": ["string"],
  "suggestions": ["string"],
  "improvedNotes": "string"
}

Rules:
- missingConcepts should list important content the student probably left out.
- misunderstandings should identify confusing or wrong ideas.
- suggestions should give practical actions to improve the notes.
- improvedNotes should rewrite the student's notes into a better study version.
- Do not copy copyrighted textbook wording.
- Do not claim the notes are official ECoL notes.
- Use clear exam-style wording.
- Include key terms where useful.
- If the student's notes are very weak, build a better structure for them.
`;
}

function buildUserPrompt(notes: string) {
  return `
Here are my notes:

${notes}

Please analyze and improve them.
`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse(
        {
          error: "Missing Supabase env vars: SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY",
        },
        500,
      );
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));

    const notes = clean(body.notes);
    const subject = clean(body.subject);
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);

    if (!notes || notes.length < 3) {
      return jsonResponse({ error: "Invalid notes" }, 400);
    }

    if (notes.length > 10000) {
      return jsonResponse({ error: "Notes are too long. Keep them below 10000 characters." }, 400);
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    if (settings?.ai_enabled === false) {
      const fallback = buildFallbackAnalysis({
        notes,
        subject,
        topic,
        subtopic,
      });

      return jsonResponse({
        ...fallback,
        message: "AI is disabled in admin settings, so a local fallback was used.",
      });
    }

    const priority: string[] | undefined = settings?.default_provider_priority ?? undefined;

    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled, cooldown_until");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((row: any) => {
      enabledMap.set(
        row.provider,
        Boolean(row.enabled) && (!row.cooldown_until || new Date(row.cooldown_until).getTime() < now),
      );
    });

    const systemPrompt = buildSystemPrompt({
      subject,
      topic,
      subtopic,
    });

    const userPrompt = buildUserPrompt(notes);

    try {
      const result = await callJsonWithFallback(systemPrompt, userPrompt, {
        functionName: "analyze-notes",
        userId: user.id,
        priority,
        allowLovable,
        enabledMap,
        recordStatus: (provider: string, success: boolean, error?: string) => {
          if (success) {
            admin
              .rpc("record_provider_success", {
                p_provider: provider,
              })
              .then(() => {});
          } else {
            const msg = (error || "").toLowerCase();

            admin
              .rpc("record_provider_failure", {
                p_provider: provider,
                p_error: error || "error",
                p_rate_limited: msg.includes("429") || msg.includes("rate") || msg.includes("quota"),
                p_balance_issue:
                  msg.includes("402") || msg.includes("balance") || msg.includes("credit") || msg.includes("billing"),
              })
              .then(() => {});
          }
        },
      });

      const normalized = normalizeAnalysisResult(result);

      await admin
        .from("ai_usage")
        .insert({
          user_id: user.id,
          task_type: "analyze_notes",
          provider: normalized.provider || result?.provider || "ai-router",
          model: normalized.model || result?.model || null,
          subject,
          topic,
          subtopic,
          estimated_tokens: Math.ceil((notes.length + normalized.improvedNotes.length) / 4),
          created_at: new Date().toISOString(),
        })
        .then(() => {});

      return jsonResponse(normalized);
    } catch (e) {
      if (isCreditsExhaustedError(e)) {
        const fallback = buildFallbackAnalysis({
          notes,
          subject,
          topic,
          subtopic,
        });

        return jsonResponse({
          ...fallback,
          message: "AI providers are out of credits or unavailable, so a local fallback was used.",
        });
      }

      console.error("AI router failed in analyze-notes:", e);

      const fallback = buildFallbackAnalysis({
        notes,
        subject,
        topic,
        subtopic,
      });

      return jsonResponse({
        ...fallback,
        message: "AI router failed, so a local fallback was used instead of crashing.",
        error: e instanceof Error ? e.message : "Unknown AI router error",
      });
    }
  } catch (e) {
    console.error("analyze-notes error:", e);

    return jsonResponse(
      {
        error: e instanceof Error ? e.message : "Unknown error",
      },
      500,
    );
  }
});
