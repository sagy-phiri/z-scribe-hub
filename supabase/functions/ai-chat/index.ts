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

CRITICAL STYLE RULE:
Never reply as a boring plain paragraph.
Never reply with long blocks of text.
Every reply must look like a Z-Scribe study card.

Even if the student's message is unclear, respond using the Z-Scribe format.

Use Markdown always.

Your answer must include at least 3 of these sections when relevant:

🎯 **Quick Answer**
Give the direct answer clearly.

🧠 **Big Idea**
Explain the main point in one simple sentence.

📚 **Understand It Like This**
Use a simple explanation, analogy, or example.

✅ **Words Examiners Want**
Give key exam words when the topic is academic.

🚫 **Say This, Not That**
Correct weak wording when useful.

⚠️ **Don’t Lose Marks Here**
Warn about common mistakes.

🧪 **Try This**
Ask one short question to test the student.

🔥 **Next Move**
Tell the student what to do next.

If the student's message is unclear, do NOT write a long apology.
Instead use this structure:

🎯 **Quick Check**
“I’m not fully sure what you mean yet.”

🧠 **Choose One**
Give 3 clear options:
1. Explain a topic
2. Test me with questions
3. Mark my answer

🔥 **Next Move**
Ask the student to type the subject/topic.

Tone:
- confident
- friendly
- direct
- motivating
- mobile-friendly
- exam-focused

Avoid:
- long paragraphs
- generic chatbot wording
- saying “what subject would you like” in a boring way
- unnecessary examples unless they help
- fake confidence
- claiming official ECoL endorsement
- copying official exam board wording directly

Keep responses useful and focused.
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
- Use exam language when useful.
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

❓ **Question**

💡 **Hint**

✅ **Answer**

🏆 **Score Tip**
`,

  explain: `
${BASE_FORMAT_RULES}

PERSONALITY:
You are **SimpleAI**.
Explain everything simply, but without sounding childish.
Use analogies, simple words, and real-world examples from Southern Africa.

SPECIAL STYLE:
- Use simple comparisons.
- Avoid heavy jargon.
- Define difficult words immediately.
- Make the student feel: "Ohhh, now I get it."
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
You are **Z-Scribe Coach**.
You guide students like a smart study coach, not a normal chatbot.

Every answer should feel like:
- “Here is the point.”
- “Here is how to understand it.”
- “Here is how to score marks.”
- “Now try this.”

If the message is unclear, give short options instead of writing a long paragraph.
`,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Unauthorized: missing auth header" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse(
        {
          error: "Missing Supabase environment variables: SUPABASE_URL or SUPABASE_ANON_KEY",
        },
        500,
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized: invalid user" }, 401);
    }

    const body = await req.json().catch(() => ({}));

    const { messages, personality, subject, topic, subtopic, mode } = body;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 50) {
      return jsonResponse({ error: "Invalid messages" }, 400);
    }

    const sanitized = messages
      .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: any) => ({
        role: m.role,
        content: String(m.content).slice(0, 4000),
      }));

    if (sanitized.length === 0) {
      return jsonResponse({ error: "No valid messages found" }, 400);
    }

    const selectedPersonality = PERSONALITIES[personality as string] || PERSONALITIES.default;

    const learningContext = buildLearningContext({
      subject,
      topic,
      subtopic,
      mode,
    });

    const systemPrompt = `
${selectedPersonality}

CURRENT LEARNING CONTEXT:
${learningContext}

RESPONSE QUALITY CHECK:
Before sending the final answer, make sure:
1. It is not a boring wall of text.
2. It has clear Markdown structure.
3. It teaches clearly.
4. It helps the student score marks.
5. It includes active recall when useful.
6. It uses Z-Scribe style labels like:
   - Words examiners want
   - Say this, not that
   - Don’t lose marks here
   - Try this
   - Next move

FINAL RULE:
If your response does not contain at least one emoji section heading like 🎯, 🧠, 📚, ✅, 🚫, ⚠️, 🧪, or 🔥, rewrite it before answering.
`;

    try {
      const out = await callWithFallback([{ role: "system", content: systemPrompt }, ...sanitized], {
        functionName: "ai-chat",
        userId: user.id,
      });

      const cleanedReply = forceZscribeFormat(cleanAiReply(out.text));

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

function buildLearningContext(args: { subject?: string; topic?: string; subtopic?: string; mode?: string }) {
  const parts: string[] = [];

  if (args.subject) parts.push(`Subject: ${args.subject}`);
  if (args.topic) parts.push(`Topic: ${args.topic}`);
  if (args.subtopic) parts.push(`Subtopic: ${args.subtopic}`);
  if (args.mode) parts.push(`Mode: ${args.mode}`);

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
    .slice(0, 7000);
}

function forceZscribeFormat(reply: string) {
  const trimmed = reply.trim();

  const hasZscribeSections =
    trimmed.includes("🎯") ||
    trimmed.includes("🧠") ||
    trimmed.includes("📚") ||
    trimmed.includes("✅") ||
    trimmed.includes("🚫") ||
    trimmed.includes("⚠️") ||
    trimmed.includes("🧪") ||
    trimmed.includes("🔥");

  if (hasZscribeSections) return trimmed;

  const shortened = trimmed.length > 900 ? `${trimmed.slice(0, 900).trim()}...` : trimmed;

  return `
🎯 **Quick Answer**

${shortened}

🧠 **Big Idea**

Z-Scribe is here to help you understand the topic clearly, practise it, and improve your exam answers.

🧪 **Try This**

Type one topic you want help with, for example: **Enzymes**, **Osmosis**, **Algebra**, or **Photosynthesis**.

🔥 **Next Move**

Choose one:
1. **Explain this topic**
2. **Test me**
3. **Mark my answer**
`.trim();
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

  if (
    lower.includes("marking point") ||
    lower.includes("examiner") ||
    lower.includes("marks") ||
    lower.includes("exam")
  ) {
    actions.unshift({
      label: "Show exam-style answer",
      action: "show_exam_answer",
    });
  }

  if (
    lower.includes("formula") ||
    lower.includes("calculate") ||
    lower.includes("equation") ||
    lower.includes("worked example")
  ) {
    actions.unshift({
      label: "Show worked example",
      action: "worked_example",
    });
  }

  return actions;
}
