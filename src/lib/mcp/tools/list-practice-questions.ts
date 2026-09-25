import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_practice_questions",
  title: "List practice questions",
  description: "List approved LGCSE practice questions for a subject, optionally filtered by topic.",
  inputSchema: {
    subject: z.string().trim().min(1).describe("Subject name, e.g. Biology."),
    topic: z.string().trim().optional().describe("Optional topic filter."),
    limit: z.number().int().min(1).max(25).optional().describe("Max questions (default 10)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ subject, topic, limit }, ctx) => {
    if (!ctx.isAuthenticated()) throw new ToolError("Not authenticated");
    let q = supabaseForUser(ctx)
      .from("zscribe_questions")
      .select("id,subject,topic,subtopic,difficulty,marks,question_text")
      .ilike("subject", subject)
      .eq("status", "approved")
      .limit(limit ?? 10);
    if (topic) q = q.ilike("topic", `%${topic}%`);
    const { data, error } = await q;
    if (error) throw new ToolError(error.message);
    const questions = (data ?? []).map((r) => ({
      id: r.id, subject: r.subject, topic: r.topic, subtopic: r.subtopic,
      difficulty: r.difficulty, marks: r.marks, question_text: r.question_text,
    }));
    return { content: [{ type: "text", text: JSON.stringify(questions) }], structuredContent: { questions } };
  },
});
