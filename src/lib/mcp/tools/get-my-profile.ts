import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_my_profile",
  title: "Get my study profile",
  description: "Return the signed-in student's name, school, selected subjects, learning style and personal Why.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    if (!ctx.isAuthenticated()) throw new ToolError("Not authenticated");
    const { data, error } = await supabaseForUser(ctx)
      .from("profiles")
      .select("full_name,school_name,selected_subjects,learning_style,why_statement")
      .eq("id", ctx.getUserId()!)
      .maybeSingle();
    if (error) throw new ToolError(error.message);
    if (!data) throw new ToolError("Profile not found");
    const profile = {
      full_name: data.full_name,
      school_name: data.school_name,
      selected_subjects: data.selected_subjects ?? [],
      learning_style: data.learning_style,
      why_statement: data.why_statement,
    };
    return { content: [{ type: "text", text: JSON.stringify(profile) }], structuredContent: { profile } };
  },
});
