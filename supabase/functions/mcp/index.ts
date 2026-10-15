// supabase function: mcp
import { auth, defineMcp, defineTool, ToolError } from "npm:@lovable.dev/mcp-js@3.1.0";
import { createClient } from "npm:@supabase/supabase-js@2.48.1";
import { z } from "npm:zod@3.24.2";
import { createSupabaseHandler } from "npm:@lovable.dev/mcp-js@3.1.0/stacks/supabase";

function runtimeEnv(name: string): string | undefined {
	const runtime = globalThis as any;
	return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

function configuredEnv(names: string[]): string | undefined {
	for (const name of names) {
		const value = runtimeEnv(name)?.trim();
		if (value) return value;
	}
	return undefined;
}

function supabaseProjectUrl(): string {
	const url = configuredEnv(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
	if (!url) throw new Error("SUPABASE_URL (or VITE_SUPABASE_URL) is required");
	return url;
}

function supabasePublishableKey(): string {
	const direct = configuredEnv(["SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY"]);
	if (direct) return direct;
	const legacy = configuredEnv(["SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"]);
	if (legacy) return legacy;
	throw new Error("SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY is required");
}

function supabaseForUser(ctx: any) {
	const token = ctx.getToken();
	if (!token) throw new ToolError("Not authenticated");
	return createClient(supabaseProjectUrl(), supabasePublishableKey(), {
		global: { headers: { Authorization: `Bearer ${token}` } },
		auth: { persistSession: false, autoRefreshToken: false },
	});
}

const getMyProfile = defineTool({
	name: "get_my_profile",
	title: "Get my study profile",
	description: "Return the signed-in student's name, school, selected subjects, learning style and personal Why.",
	inputSchema: {},
	annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
	handler: async (_args: any, ctx: any) => {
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

const listPracticeQuestions = defineTool({
	name: "list_practice_questions",
	title: "List practice questions",
	description: "List approved LGCSE practice questions for a subject, optionally filtered by topic.",
	inputSchema: {
		subject: z.string().trim().min(1).describe("Subject name, e.g. Biology."),
		topic: z.string().trim().optional().describe("Optional topic filter."),
		limit: z.number().int().min(1).max(25).optional().describe("Max questions (default 10)."),
	},
	annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
	handler: async ({ subject, topic, limit }: any, ctx: any) => {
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
		const questions = (data ?? []).map((r: any) => ({
			id: r.id,
			subject: r.subject,
			topic: r.topic,
			subtopic: r.subtopic,
			difficulty: r.difficulty,
			marks: r.marks,
			question_text: r.question_text,
		}));
		return { content: [{ type: "text", text: JSON.stringify(questions) }], structuredContent: { questions } };
	},
});

const projectRef = "zcywcskomwhuqtmfvwmf";

const mcp = defineMcp({
	name: "z-scribe-study-hub",
	title: "Z-Scribe Study Hub",
	version: "0.1.0",
	instructions:
		"Tools for Z-Scribe, an LGCSE study hub. Use `get_my_profile` to see the student's subjects and goals, and `list_practice_questions` to fetch approved practice questions.",
	auth: auth.oauth.issuer({
		issuer: `https://${projectRef}.supabase.co/auth/v1`,
		acceptedAudiences: "authenticated",
	}),
	tools: [getMyProfile, listPracticeQuestions],
});

Deno.serve(createSupabaseHandler(mcp, { functionName: "mcp" }));
