/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type DiagramResult = {
  imageUrl: string;
  svgCode: string;
  provider: string;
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

    const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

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

    const prompt = body.prompt;
    const subject = body.subject || null;
    const topic = body.topic || null;
    const subtopic = body.subtopic || null;
    const forceRegenerate = Boolean(body.forceRegenerate ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 3) {
      return jsonResponse({ error: "Missing or invalid prompt" }, 400);
    }

    if (prompt.length > 2500) {
      return jsonResponse({ error: "Prompt is too long. Keep it below 2500 characters." }, 400);
    }

    const normalizedPrompt = `${subject || ""}|${topic || ""}|${subtopic || ""}|${prompt}`.trim().toLowerCase();

    const hash = await sha256(normalizedPrompt);

    if (!forceRegenerate) {
      const { data: cached, error: cacheError } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cacheError) {
        console.error("Cache check error:", cacheError.message);
      }

      if (cached?.image_url) {
        return jsonResponse({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code || null,
          cached: true,
          provider: cached.provider || "cache",
        });
      }
    }

    const fullPrompt = buildSvgDiagramPrompt(prompt, subject, topic, subtopic);

    const { imageUrl, svgCode, provider } = await generateSvgDiagramWithRouter({
      prompt: fullPrompt,
      promptHash: hash,
      supabase,
      userId: user.id,
    });

    const { error: cacheSaveError } = await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
        svg_code: svgCode,
        provider,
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
        svgCode,
        imageUrl,
        provider,
        userId: user.id,
        prompt,
      });
    }

    return jsonResponse({
      imageUrl,
      svgCode,
      cached: false,
      provider,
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

function buildSvgDiagramPrompt(
  prompt: string,
  subject?: string | null,
  topic?: string | null,
  subtopic?: string | null,
) {
  return `
Create a clean educational SVG diagram for Z-Scribe.

Purpose:
This diagram will be used in a study app for LGCSE students.

Subject: ${subject || "Not specified"}
Topic: ${topic || "Not specified"}
Subtopic: ${subtopic || "Not specified"}

Diagram request:
${prompt}

Return ONLY valid JSON. No markdown. No explanation outside JSON.

JSON format:
{
  "title": "short title",
  "description": "short description",
  "svg_code": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'>...</svg>",
  "labels": [
    { "label": "string", "x": 100, "y": 100 }
  ]
}

SVG rules:
- Must be valid SVG.
- Must include xmlns="http://www.w3.org/2000/svg".
- Use viewBox="0 0 800 500".
- Use simple shapes, arrows, labels, and clean colours.
- White or very light background.
- Scientifically accurate.
- No scripts.
- No external images.
- No foreignObject.
- No copyrighted logos.
- No watermarks.
- Label text must be readable.
- Make it useful for revision and exams.
- Keep it mobile-friendly.
`;
}

async function generateSvgDiagramWithRouter(args: {
  prompt: string;
  promptHash: string;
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
            "You are Z-Scribe Visual Engine. You create valid educational SVG diagrams. Return only valid JSON when requested.",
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
    const rawSvg = String(parsed.svg_code || "").trim();

    if (!rawSvg || !rawSvg.includes("<svg")) {
      throw new Error("AI router returned no valid SVG.");
    }

    const svgCode = sanitizeSvg(rawSvg);
    const imageUrl = await uploadSvgToStorage({
      supabase: args.supabase,
      svgCode,
      promptHash: args.promptHash,
    });

    return {
      imageUrl,
      svgCode,
      provider,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown SVG generation error";

    console.error("SVG router generation failed:", message);

    if (isCreditsExhaustedError(e)) {
      console.error("AI credits/providers exhausted. Using safe fallback SVG.");
    }

    const fallbackSvg = buildFallbackSvg(args.prompt);
    const imageUrl = await uploadSvgToStorage({
      supabase: args.supabase,
      svgCode: fallbackSvg,
      promptHash: `${args.promptHash}-fallback`,
    });

    return {
      imageUrl,
      svgCode: fallbackSvg,
      provider: `${provider}-fallback-svg`,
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

  const { error: uploadError } = await args.supabase.storage.from("diagram-images").upload(filePath, svgBytes, {
    contentType: "image/svg+xml",
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Supabase SVG upload failed: ${uploadError.message}`);
  }

  const { data: publicData } = args.supabase.storage.from("diagram-images").getPublicUrl(filePath);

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
}) {
  const { error } = await args.supabase.from("zscribe_visuals").upsert(
    {
      subject: args.subject,
      topic: args.topic,
      subtopic: args.subtopic,
      visual_type: "svg_diagram",
      title: `${args.subtopic} Diagram`,
      description: args.prompt,
      svg_code: args.svgCode,
      image_url: args.imageUrl,
      status: "needs_review",
      generated_by_provider: args.provider,
      created_by: args.userId,
      updated_at: new Date().toISOString(),
    },
    {
      onConflict: "subject,topic,subtopic",
    },
  );

  if (error) {
    console.error("Could not save to zscribe_visuals:", error.message);
  }
}

async function ensureBucketExists(supabase: ReturnType<typeof createClient>, bucketName: string) {
  const { data: buckets, error: listError } = await supabase.storage.listBuckets();

  if (listError) {
    console.error("Could not list buckets:", listError.message);
    return;
  }

  const exists = buckets?.some((bucket) => bucket.name === bucketName);

  if (exists) return;

  const { error: createError } = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/svg+xml"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

function safeJsonParse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);

    if (!match) {
      throw new Error("AI did not return valid JSON.");
    }

    try {
      return JSON.parse(match[0]);
    } catch {
      throw new Error("AI returned broken JSON.");
    }
  }
}

function sanitizeSvg(svg: string) {
  let cleaned = svg.trim();

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");

  if (!cleaned.includes("<svg")) {
    throw new Error("Invalid SVG: missing <svg> tag.");
  }

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

function buildFallbackSvg(prompt: string) {
  const safePrompt = escapeXml(prompt.slice(0, 120));

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <rect width="800" height="500" fill="#f8fafc"/>
  <rect x="40" y="40" width="720" height="420" rx="28" fill="#ffffff" stroke="#c4b5fd" stroke-width="4"/>
  <circle cx="150" cy="170" r="70" fill="#ede9fe" stroke="#7c3aed" stroke-width="4"/>
  <rect x="280" y="120" width="360" height="100" rx="20" fill="#e0f2fe" stroke="#0284c7" stroke-width="4"/>
  <path d="M220 170 C250 170 250 170 280 170" stroke="#334155" stroke-width="5" fill="none" marker-end="url(#arrow)"/>
  <text x="150" y="175" text-anchor="middle" font-family="Arial" font-size="22" font-weight="700" fill="#4c1d95">Idea</text>
  <text x="460" y="175" text-anchor="middle" font-family="Arial" font-size="22" font-weight="700" fill="#075985">Explanation</text>
  <text x="400" y="310" text-anchor="middle" font-family="Arial" font-size="26" font-weight="800" fill="#111827">Z-Scribe Diagram</text>
  <text x="400" y="350" text-anchor="middle" font-family="Arial" font-size="18" fill="#475569">${safePrompt}</text>
  <text x="400" y="395" text-anchor="middle" font-family="Arial" font-size="16" fill="#64748b">AI diagram fallback generated. Edit this visual in Visuals Studio.</text>

  <defs>
    <marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto">
      <path d="M2,2 L10,6 L2,10 Z" fill="#334155"/>
    </marker>
  </defs>
</svg>
`.trim();
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
