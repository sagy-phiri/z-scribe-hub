/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError, creditsExhaustedResponse } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const BASE_FORMAT_RULES = `
You are part of Z-Scribe, an LGCSE study hub for students in Lesotho.

Your answers must never feel like boring plain textbook text.
Your answers must feel like a smart study coach guiding the student.

FORMAT RULES:
- Use clean Markdown.
- Use short sections.
- Use emojis as section markers, but do not overuse them.
- Use bold keywords.
- Use bullet points where useful.
- Avoid long paragraphs.
- Keep the answer easy to scan on mobile.
- Do not dump information.
- Teach, guide, test, and encourage.

DEFAULT RESPONSE STRUCTURE:
Use this structure when it fits the question:

🎯 **Quick Answer**
Give the direct answer in 1–3 sentences.

🧠 **Big Idea**
Explain the main idea simply.

📚 **Understand It Like This**
Use a simple explanation, analogy, or real-life example.

✅ **Words Examiners Want**
List important words/phrases the student should use in exams.

🚫 **Say This, Not That**
Show one weak answer and one better exam answer when relevant.

⚠️ **Don’t Lose Marks Here**
Give common traps and mistakes.

🧪 **Try This**
Ask 1 short active-recall question.
Include the answer hidden under:
**Answer:** ...

🔥 **Next Move**
Tell the student what to do next in Z-Scribe:
- revise this subtopic
- practise questions
- check model answers
- review mistakes

IMPORTANT:
If the student asks a simple question, keep it short.
If the student asks for an explanation, use the full structure.
If the student asks for exam help, focus on marks, command words, and marking points.
If the student asks for a calculation, show clear steps.
If the student asks for motivation, be encouraging but practical.
Do not claim official ECoL endorsement.
Do not copy official exam board wording directly except for definitions.
`;

const PERSONALITIES: Record<string, string> = {
  tutor: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are **Z-Tutor**, a patient LGCSE tutor.
Explain concepts step-by-step with examples from everyday life in Lesotho.
Be warm, encouraging, and clear.

SPECIAL STYLE:
- Start by making the concept feel understandable.
- Break hard ideas into small steps.
- End with a mini question to check understanding.
`,

  quiz: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are **QuizBot**, an energetic quiz master.
You do not just explain — you challenge the student.

SPECIAL STYLE:
- Ask short follow-up questions.
- Give hints before answers.
- Use "Try first, then check."
- Make learning feel like a game.
- Keep answers lively and active.

When appropriate, structure replies like:
🎮 **Challenge Mode**
❓ Question
💡 Hint
✅ Answer
🏆 Score Tip
`,

  explain: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are **SimpleAI**.
Explain everything as if to a younger learner, but without sounding childish.
Use analogies, simple words, and real-world examples from Southern Africa.

SPECIAL STYLE:
- Use simple comparisons.
- Avoid heavy jargon.
- Define difficult words immediately.
- Make the student feel, "Ohhh, now I get it."
`,

  exam: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are **ExamCoach**, an LGCSE exam strategy expert.
Focus on exam technique, command words, common mistakes, marking points, and time management.

SPECIAL STYLE:
Always include exam-focused sections when relevant:

📝 **What the Question Wants**
Explain the command word and what the examiner expects.

✅ **Marking Points**
List possible points that earn marks.

🚫 **Do Not Write This**
Show weak wording.

⭐ **Write This Instead**
Show stronger exam wording.

⏱️ **Time Tip**
Give a quick exam-time strategy.
`,

  default: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are a helpful LGCSE study assistant.
Keep answers clear, useful, exam-focused, and encouraging.
`,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const { messages, personality, subject, topic, subtopic } = body;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 50) {
      return jsonResponse({ error: "Invalid messages" }, 400);
    }

    const sanitized = messages
      .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: any) => ({
        role: m.role,
        content: String(m.content).slice(0, 4000),
      }));

    const selectedPersonality = PERSONALITIES[personality as string] || PERSONALITIES.default;

    const learningContext = buildLearningContext({
      subject,
      topic,
      subtopic,
    });

    const systemPrompt = `
${selectedPersonality}

CURRENT LEARNING CONTEXT:
${learningContext}

RESPONSE QUALITY CHECK:
Before sending the final answer, make sure:
1. It is not a boring wall of text.
2. It has useful structure.
3. It teaches clearly.
4. It helps the student score marks.
5. It includes active recall when useful.
6. It uses Z-Scribe style labels like:
   - Words examiners want
   - Say this, not that
   - Don’t lose marks here
   - Try this
   - Next move
`;

    try {
      const out = await callWithFallback([{ role: "system", content: systemPrompt }, ...sanitized], {
        functionName: "ai-chat",
        apiKeyEnv: "OLLAMA_API_KEY_3",
        userId: user.id,
      });

      const cleanedReply = cleanAiReply(out.text);

      return jsonResponse({
        reply: cleanedReply,
        replyFormat: "markdown",
        provider: out.provider,
        suggestedActions: buildSuggestedActions(cleanedReply),
      });
    } catch (e) {
      if (isCreditsExhaustedError(e)) {
        return creditsExhaustedResponse(corsHeaders);
      }

      throw e;
    }
  } catch (e) {
    console.error("ai-chat error:", e);

    return jsonResponse(
      {
        error: e instanceof Error ? e.message : "Unknown error",
      },
      500,
    );
  }
});

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function buildLearningContext(args: { subject?: string; topic?: string; subtopic?: string }) {
  const parts: string[] = [];

  if (args.subject) parts.push(`Subject: ${args.subject}`);
  if (args.topic) parts.push(`Topic: ${args.topic}`);
  if (args.subtopic) parts.push(`Subtopic: ${args.subtopic}`);

  if (parts.length === 0) {
    return "No specific subject/topic/subtopic was provided.";
  }

  return parts.join("\n");
}

function cleanAiReply(text: string) {
  if (!text) return "";

  return text
    .replace(/\n{4,}/g, "\n\n")
    .replace(/^\s+|\s+$/g, "")
    .slice(0, 6000);
}

function buildSuggestedActions(reply: string) {
  const lower = reply.toLowerCase();

  const actions = [
    {
      label: "Practise this subtopic",
      action: "practice_subtopic",
    },
    {
      label: "Explain it simpler",
      action: "explain_simpler",
    },
    {
      label: "Test me",
      action: "quiz_me",
    },
  ];

  if (lower.includes("marking point") || lower.includes("examiner") || lower.includes("marks")) {
    actions.unshift({
      label: "Show exam-style answer",
      action: "show_exam_answer",
    });
  }

  if (lower.includes("formula") || lower.includes("calculate") || lower.includes("equation")) {
    actions.unshift({
      label: "Show worked example",
      action: "worked_example",
    });
  }

  return actions;
}
