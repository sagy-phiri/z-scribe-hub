/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  callWithFallback,
  isCreditsExhaustedError,
} from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type VisualKind =
  | "diagram"
  | "table"
  | "flowchart"
  | "cycle"
  | "graph"
  | "comparison"
  | "formula"
  | "process"
  | "labelled_diagram"
  | "auto";

type DiagramResult = {
  imageUrl: string;
  svgCode: string;
  provider: string;
  title: string;
  description: string;
  visualType: string;
  labels: unknown[];
};

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);

  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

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

function asVisualKind(value: unknown): VisualKind {
  const v = clean(value).toLowerCase();

  const allowed: VisualKind[] = [
    "diagram",
    "table",
    "flowchart",
    "cycle",
    "graph",
    "comparison",
    "formula",
    "process",
    "labelled_diagram",
    "auto",
  ];

  return allowed.includes(v as VisualKind) ? (v as VisualKind) : "auto";
}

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
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse(
        {
          error:
            "Missing Supabase environment variables. Check SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.",
        },
        500,
      );
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized: invalid user" }, 401);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const userEmail = user.email?.toLowerCase() || "";

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    const isAdmin =
      userEmail === "saggyphiri@outlook.com" ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "visuals_editor";

    if (!isAdmin) {
      return jsonResponse(
        {
          error: "Forbidden: admin or visuals editor access required",
          email: userEmail,
          role: profile?.role || null,
        },
        403,
      );
    }

    const body = await req.json().catch(() => ({}));

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const visualType = asVisualKind(body.visualType || body.visual_type || "auto");
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) {
      return jsonResponse({ error: "Missing or invalid prompt" }, 400);
    }

    if (prompt.length > 3000) {
      return jsonResponse(
        { error: "Prompt is too long. Keep it below 3000 characters." },
        400,
      );
    }

    const normalizedPrompt = `${subject || ""}|${topic || ""}|${
      subtopic || ""
    }|${visualType}|${prompt}`.trim().toLowerCase();

    const hash = await sha256(normalizedPrompt);

    if (!forceRegenerate) {
      const { data: cached, error: cacheError } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cacheError) {
        console.error("Cache check error:", cacheError.message);
      }

      if (cached?.image_url && cached?.svg_code) {
        return jsonResponse({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code,
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || `${subtopic || topic || subject || "Diagram"}`,
          description: cached.description || "",
          visualType: cached.visual_type || visualType,
          labels: cached.labels || [],
        });
      }
    }

    const fullPrompt = buildSvgDiagramPrompt({
      prompt,
      subject,
      topic,
      subtopic,
      visualType,
    });

    const result = await generateSvgDiagramWithRouter({
      prompt: fullPrompt,
      originalPrompt: prompt,
      promptHash: hash,
      visualType,
      subject,
      topic,
      subtopic,
      supabase,
      userId: user.id,
    });

    const { error: cacheSaveError } = await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: result.imageUrl,
        svg_code: result.svgCode,
        provider: result.provider,
        title: result.title,
        description: result.description,
        visual_type: result.visualType,
        labels: result.labels,
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "prompt_hash",
      },
    );

    if (cacheSaveError) {
      console.error("Could not save diagram_images cache:", cacheSaveError.message);
    }

    if (saveToVisuals && subject && topic && subtopic) {
      await saveToZscribeVisuals({
        supabase,
        subject,
        topic,
        subtopic,
        svgCode: result.svgCode,
        imageUrl: result.imageUrl,
        provider: result.provider,
        userId: user.id,
        prompt,
        title: result.title,
        description: result.description,
        visualType: result.visualType,
        labels: result.labels,
      });
    }

    return jsonResponse({
      imageUrl: result.imageUrl,
      svgCode: result.svgCode,
      cached: false,
      provider: result.provider,
      title: result.title,
      description: result.description,
      visualType: result.visualType,
      labels: result.labels,
    });
  } catch (e) {
    console.error("generate-diagram error:", e);

    return jsonResponse(
      {
        error: e instanceof Error ? e.message : "Unknown error",
        fallback: true,
      },
      500,
    );
  }
});

function buildSvgDiagramPrompt(args: {
  prompt: string;
  subject?: string | null;
  topic?: string | null;
  subtopic?: string | null;
  visualType: VisualKind;
}) {
  return `
You are Z-Scribe Visual Engine.

Create a high-quality educational SVG visual for LGCSE students.

This visual can be:
- labelled diagram
- table
- comparison table
- flowchart
- cycle
- graph
- process diagram
- formula card
- annotated concept map
- step-by-step explanation panel

Subject: ${args.subject || "Not specified"}
Topic: ${args.topic || "Not specified"}
Subtopic: ${args.subtopic || "Not specified"}
Requested visual type: ${args.visualType}

Teacher/admin request:
${args.prompt}

Return ONLY valid JSON. No markdown. No explanation outside JSON.

JSON format:
{
  "title": "short useful title",
  "description": "1 sentence description",
  "visual_type": "diagram|table|flowchart|cycle|graph|comparison|formula|process|labelled_diagram",
  "labels": [
    { "label": "string", "x": 100, "y": 100 }
  ],
  "svg_code": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'>...</svg>"
}

Quality rules:
- The SVG must be complete and valid.
- Must include xmlns="http://www.w3.org/2000/svg".
- Must include viewBox="0 0 800 500".
- Use a clean light background.
- Use readable text.
- Use simple shapes, arrows, labels, legends, tables, and callouts.
- Make the visual useful for revision and exams.
- Make the content scientifically/mathematically accurate.
- Use enough detail, but do not overcrowd.
- Use high contrast.
- Use mobile-friendly font sizes.
- Use original educational design.
- No scripts.
- No external images.
- No foreignObject.
- No copyrighted logos.
- No watermarks.
- Do not return placeholder SVG.
- Do not return "<svg>...</svg>".
- Do not leave svg_code empty.

Design style:
- Clean premium educational look.
- White/light background.
- Purple, cyan, blue, green, amber accent colours.
- Rounded cards and labels.
- Soft shadows if possible using simple SVG filters.

If requested visual type is table or comparison:
- Make an actual SVG table with rows, columns, headings, and readable text.

If requested visual type is graph:
- Include axes, labels, units if known, plotted line/bar/curve, and a short note.

If requested visual type is flowchart/process/cycle:
- Use arrows and numbered steps.

If requested visual type is labelled_diagram:
- Use labels connected by leader lines.

If requested visual type is formula:
- Show formula, meaning of symbols, units, and one tiny example if useful.
`;
}

async function generateSvgDiagramWithRouter(args: {
  prompt: string;
  originalPrompt: string;
  promptHash: string;
  visualType: VisualKind;
  subject?: string | null;
  topic?: string | null;
  subtopic?: string | null;
  supabase: ReturnType<typeof createClient>;
  userId: string;
}): Promise<DiagramResult> {
  let provider = "fallback";

  try {
    const out = await callWithFallback(
      [
        {
          role: "system",
          content:
            "You are Z-Scribe Visual Engine. You create complete, valid, beautiful educational SVG visuals. Return only valid JSON when requested.",
        },
        {
          role: "user",
          content: args.prompt,
        },
      ],
      {
        functionName: "generate-diagram-svg",
        userId: args.userId,
      },
    );

    provider = out.provider || "ai-router";

    const parsed = safeJsonParse(out.text);

    const title = clean(parsed.title) || `${args.subtopic || args.topic || "Study Visual"}`;
    const description = clean(parsed.description) || "Educational visual generated for revision.";
    const parsedVisualType = clean(parsed.visual_type) || args.visualType || "diagram";
    const labels = Array.isArray(parsed.labels) ? parsed.labels : [];

    const rawSvg = clean(parsed.svg_code);

    if (!rawSvg || !rawSvg.includes("<svg")) {
      throw new Error("AI router returned no valid SVG.");
    }

    const svgCode = sanitizeSvg(rawSvg);

    if (isPlaceholderSvg(svgCode)) {
      throw new Error("AI returned placeholder SVG.");
    }

    const imageUrl = await uploadSvgToStorage({
      supabase: args.supabase,
      svgCode,
      promptHash: args.promptHash,
    });

    return {
      imageUrl,
      svgCode,
      provider,
      title,
      description,
      visualType: parsedVisualType,
      labels,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown SVG generation error";
    console.error("SVG router generation failed:", message);

    if (isCreditsExhaustedError(e)) {
      console.error("AI credits/providers exhausted. Using smart fallback SVG.");
    }

    const fallbackSvg = buildSmartFallbackSvg({
      prompt: args.originalPrompt,
      subject: args.subject,
      topic: args.topic,
      subtopic: args.subtopic,
      visualType: args.visualType,
    });

    const imageUrl = await uploadSvgToStorage({
      supabase: args.supabase,
      svgCode: fallbackSvg.svgCode,
      promptHash: `${args.promptHash}-fallback`,
    });

    return {
      imageUrl,
      svgCode: fallbackSvg.svgCode,
      provider: `${provider}-smart-fallback-svg`,
      title: fallbackSvg.title,
      description: fallbackSvg.description,
      visualType: fallbackSvg.visualType,
      labels: fallbackSvg.labels,
    };
  }
}

async function uploadSvgToStorage(args: {
  supabase: ReturnType<typeof createClient>;
  svgCode: string;
  promptHash: string;
}) {
  await ensureBucketExists(args.supabase, "diagram-images");

  const filePath = `generated/${args.promptHash}.svg`;
  const svgBytes = new TextEncoder().encode(args.svgCode);

  const { error: uploadError } = await args.supabase.storage
    .from("diagram-images")
    .upload(filePath, svgBytes, {
      contentType: "image/svg+xml",
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Supabase SVG upload failed: ${uploadError.message}`);
  }

  const { data: publicData } = args.supabase.storage
    .from("diagram-images")
    .getPublicUrl(filePath);

  if (!publicData?.publicUrl) {
    throw new Error("Could not get public URL for uploaded SVG diagram");
  }

  return publicData.publicUrl;
}

async function saveToZscribeVisuals(args: {
  supabase: ReturnType<typeof createClient>;
  subject: string;
  topic: string;
  subtopic: string;
  svgCode: string;
  imageUrl: string;
  provider: string;
  userId: string;
  prompt: string;
  title: string;
  description: string