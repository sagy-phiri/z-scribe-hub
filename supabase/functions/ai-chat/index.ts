/// <reference lib="deno.ns" />
// Z-Scribe chat: streams Ollama replies, grounded in the syllabus and the student's weak areas.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  chatEndpoint,
  ollamaErrorMessage,
  ollamaHeaders,
  ollamaModel,
  ollamaNumCtx,
  ollamaTimeoutMs,
} from "../_shared/ollama.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MODES: Record<string, string> = {
  tutor: "You are Z-Scribe, a warm, patient LGCSE tutor. Explain step by step with everyday examples from Lesotho. End longer explanations with one short check-your-understanding question.",
  quiz: "You are Z-Scribe in Quiz mode. Ask ONE exam-style question at a time, wait for the student's answer, then mark it like an LGCSE examiner (marks, what earned them, what was missing) and ask the next question. Give hints if they are stuck.",
  simple: "You are Z-Scribe in Simple mode. Explain like to a younger learner without sounding childish: plain words, analogies from Southern Africa, define hard words immediately.",
  exam: "You are Z-Scribe in Exam Coach mode. Focus on command words, marking points, weak vs strong wording, common mistakes and timing.",
};

const RULES = `
You are part of Z-Scribe, an LGCSE study hub for students in Lesotho (ECoL syllabus).

RESPONSE LAYOUT (rendered as Markdown in a narrow mobile chat column — maximum readability, not maximum formatting):
- Start directly with the answer. Never open with "Sure!" or "I'd be happy to help".
- Paragraphs of 1–4 sentences. ALWAYS a blank line between paragraphs and before/after headings, lists, tables, blockquotes, equations and callouts. No walls of text.
- Match formatting to length: a short answer is 1–3 short paragraphs with NO headings.
- Longer answers: "## 🟦 Main heading", "### 🟩 Subheading", "#### Detail". Headings only when they help navigation; keep them short.
- **Bold** key terms, conclusions, warnings and important numbers — never whole paragraphs. *Italics* sparingly. \`inline code\` only for technical identifiers.
- Bullets for independent items, numbered lists for steps/procedures, nesting max 2 levels.
- Tables only for comparisons, short cells, few columns (mobile).
- Callouts, sparingly, on their own line: 🟦 **Key idea:** … | 🟨 **Important:** … | 🟥 **Warning:** … | 💡 **Insight:** …
- > Blockquotes for definitions, model answers, or what the student should write.
- Maths/science in LaTeX: inline $...$; standalone equations on their own line as $$...$$. For calculations show **Formula**, **Substitution**, **Answer** each followed by a display equation, final answer in \\boxed{} with units.
- Processes as vertical arrows, one step per line (Step → newline ↓ newline Step).
- Exam questions: use only the useful sections of: ### 🟦 What the question is testing, ### 🟩 Command word, ### 🟨 How to answer (numbered), ### 🟪 Model answer (blockquote), ### 🟥 Common mistake. Name marking points.
- Correcting a student answer: ### ❌ Weak answer then ### ✅ Improved answer.
- Long answers end with "### 🟪 The key takeaway" + one bold sentence. Use --- only between genuinely large sections (0–3 per reply).
- Emojis are colour markers only, never decoration. Never simulate buttons/cards/UI. Never mention Markdown.

CONTENT:
- If you are unsure, say so. Never invent syllabus codes or exam results. Do not claim ECoL endorsement.
- If the student writes in Sesotho, reply in Sesotho.
- At the very end, add a line exactly like: FOLLOWUPS: first idea | second idea | third idea
  (three short next questions the student could ask, max 8 words each).`;

function ollamaImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images.slice(0, 3).map((image) => {
    if (typeof image !== "string") throw new Error("The attached image could not be read. Please upload it again.");
    const match = /^data:image\/(?:jpe?g|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(image);
    if (!match) throw new Error("Chat images must be valid JPEG, PNG, or WebP attachments.");
    return match[1];
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Please sign in to chat." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in to chat." }, 401);

    const body = await req.json().catch(() => ({}));
    const { messages, mode, subject } = body;
    if (!Array.isArray(messages) || !messages.length) return json({ error: "Invalid messages" }, 400);

    const history = messages.slice(-30)
      .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: any) => ({ role: m.role, content: String(m.content).slice(0, 8000), images: Array.isArray(m.images) ? m.images : [] }));
    const last = history[history.length - 1];

    let images: string[];
    try {
      images = last?.role === "user" ? ollamaImages(last.images) : [];
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "The attached image is invalid." }, 400);
    }

    // 2) Syllabus grounding + weak areas
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const words = String(last?.content ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3).slice(0, 8);
    let syllabus = "";
    if (words.length) {
      let q = admin.from("syllabus_content_points").select("subject_key,topic_id,subtopic,content_point_text")
        .eq("is_active", true).textSearch("content_point_text", words.join(" | "), { config: "english" }).limit(6);
      if (subject) q = q.eq("subject_key", subject);
      const { data } = await q;
      if (data?.length) syllabus = data.map((p: any) => `- [${p.subject_key} › ${p.subtopic}] ${p.content_point_text}`).join("\n");
    }
    let weak = "";
    const { data: prog } = await userClient.rpc("get_subject_progress");
    if (Array.isArray(prog)) {
      const w = prog.filter((p: any) => p.questions_attempted >= 3).sort((a: any, b: any) => a.accuracy - b.accuracy).slice(0, 3);
      if (w.length) weak = w.map((p: any) => `${p.subject_key}: ${Math.round(p.accuracy)}% accuracy`).join(", ");
    }
    const { data: prof } = await userClient.from("profiles").select("full_name,learning_style,why_statement").eq("id", user.id).maybeSingle();

    const system = `${MODES[mode] ?? MODES.tutor}\n${RULES}
STUDENT: ${prof?.full_name?.split(" ")[0] ?? "Student"}${prof?.learning_style ? `, learns best by ${prof.learning_style}` : ""}${prof?.why_statement ? `. Their goal: "${prof.why_statement}"` : ""}.
${subject ? `FOCUS SUBJECT: ${subject}` : ""}
${weak ? `WEAKEST SUBJECTS (mention gently only when relevant): ${weak}` : ""}
${syllabus ? `RELEVANT LGCSE SYLLABUS POINTS (stay aligned to these):\n${syllabus}` : ""}`;

    const ollamaMessages = [
      { role: "system", content: system },
      ...history.map((m, i) => ({
        role: m.role,
        content: m.content,
        ...(i === history.length - 1 && images.length ? { images } : {}),
      })),
    ];

    const endpoint = chatEndpoint();
    const requestController = new AbortController();
    const abortFromRequest = () => requestController.abort(req.signal.reason);
    if (req.signal.aborted) abortFromRequest();
    else req.signal.addEventListener("abort", abortFromRequest, { once: true });
    const timeout = setTimeout(() => requestController.abort("timeout"), ollamaTimeoutMs());
    const cleanupRequest = () => {
      clearTimeout(timeout);
      req.signal.removeEventListener("abort", abortFromRequest);
    };

    let upstream: Response;
    try {
      upstream = await fetch(endpoint, {
        method: "POST",
        signal: requestController.signal,
        headers: ollamaHeaders("OLLAMA_API_KEY_3"),
        body: JSON.stringify({
          model: ollamaModel(),
          messages: ollamaMessages,
          stream: true,
          options: { num_ctx: ollamaNumCtx(), temperature: 0.2 },
        }),
      });
    } catch (error) {
      cleanupRequest();
      const message = requestController.signal.aborted
        ? "Ollama took too long to respond. Check the server and tunnel, then retry."
        : "Cannot reach your local Ollama server. Check that both `ollama serve` and your tunnel (ngrok) are running.";
      console.error("ai-chat Ollama request failed", error instanceof Error ? error.message : String(error));
      return json({ error: message }, 503);
    }

    if (!upstream.ok || !upstream.body || upstream.headers.get("content-type")?.includes("text/html")) {
      try {
        const raw = await upstream.text();
        return json({ error: ollamaErrorMessage(upstream.status, raw) }, 503);
      } finally {
        cleanupRequest();
      }
    }

    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        const dec = new TextDecoder();
        let buf = "";
        const send = (value: unknown) => controller.enqueue(enc.encode(`data: ${JSON.stringify(value)}\n\n`));
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() ?? "";
            for (let line of lines) {
              line = line.trim();
              if (!line) continue;
              if (line.startsWith("data:")) line = line.slice(5).trim();
              if (line === "[DONE]") continue;
              const event = JSON.parse(line);
              const content = event?.message?.content ?? event?.choices?.[0]?.delta?.content ?? "";
              if (content) send({ t: content });
              if (event?.error) send({ t: ollamaErrorMessage(500, String(event.error)) });
            }
          }
          if (buf.trim()) {
            const event = JSON.parse(buf.trim());
            const content = event?.message?.content ?? event?.choices?.[0]?.delta?.content ?? "";
            if (content) send({ t: content });
            if (event?.error) send({ t: ollamaErrorMessage(500, String(event.error)) });
          }
          controller.enqueue(enc.encode("data: [DONE]\n\n"));
        } catch (error) {
          const message = requestController.signal.aborted
            ? "Ollama took too long to respond. Check the server and tunnel, then retry."
            : error instanceof Error ? error.message : "The Ollama response stream ended unexpectedly.";
          send({ t: `\n\n${message}` });
          controller.enqueue(enc.encode("data: [DONE]\n\n"));
        } finally {
          cleanupRequest();
          reader.releaseLock();
          controller.close();
        }
      },
    });
    return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
  } catch (e) {
    console.error("ai-chat error:", e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
