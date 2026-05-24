/// <reference lib="deno.ns" />

// Z-Scribe AI Diagram Engine
// Pure AI image generation only.
// No SVG.
// No templates.
// No fallback animal-cell diagrams.
// Output: PNG image URL saved to Supabase Storage.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

type GenerateDiagramBody = {
  prompt?: string;
  subject?: string;
  topic?: string;
  subtopic?: string;
  questionText?: string;
  question_text?: string;
  labelLetters?: string[];
  label_letters?: string[];
  force?: boolean;
  forceRegenerate?: boolean;
  saveToVisuals?: boolean;
};

const clean = (value: unknown) => String(value ?? "").trim();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);

  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function base64ToBytes(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

function extractLabelLetters(text: string) {
  const matches = text.match(/\b[A-H]\b/g);
  if (!matches) return [];

  return [...new Set(matches)];
}

function normalizeLetters(value: unknown, fallbackText: string) {
  if (Array.isArray(value)) {
    const cleaned = value.map((x) => clean(x).toUpperCase()).filter((x) => /^[A-H]$/.test(x));

    return [...new Set(cleaned)];
  }

  return extractLabelLetters(fallbackText);
}

function isLikelyOldSvgOrTemplateUrl(url: string) {
  const u = url.toLowerCase();

  return (
    u.endsWith(".svg") ||
    u.includes("image/svg") ||
    u.includes("svg") ||
    (u.includes("diagram-images/generated") && u.endsWith(".svg"))
  );
}

async function ensureBucket(supabase: any, bucketName: string) {
  const { data: buckets, error } = await supabase.storage.listBuckets();

  if (error) {
    console.error("Could not list buckets:", error.message);
    return;
  }

  if (buckets?.some((b: any) => b.name === bucketName)) return;

  const { error: createError } = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 12 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

async function uploadPngImage(args: { supabase: any; bytes: Uint8Array; filePath: string }) {
  await ensureBucket(args.supabase, "diagram-images");

  const { error } = await args.supabase.storage.from("diagram-images").upload(args.filePath, args.bytes, {
    contentType: "image/png",
    upsert: true,
  });

  if (error) {
    throw new Error(`Image upload failed: ${error.message}`);
  }

  const { data } = args.supabase.storage.from("diagram-images").getPublicUrl(args.filePath);

  if (!data?.publicUrl) {
    throw new Error("Could not get public image URL");
  }

  return data.publicUrl;
}

function buildAiDiagramPrompt(args: {
  prompt: string;
  subject: string;
  topic: string;
  subtopic: string;
  questionText: string;
  labelLetters: string[];
}) {
  const hasLetters = args.labelLetters.length > 0;

  const labelRule = hasLetters
    ? `
LABEL RULE:
The question needs letter labels: ${args.labelLetters.join(", ")}.
Use ONLY those letters as labels on the diagram.
Do NOT write the real names of the parts next to the arrows.
Example: write "A", "B", "C", not "A: nucleus" or "cell wall".
`
    : `
LABEL RULE:
Use short clean labels only when they are useful.
Do not overload the diagram with too much text.
`;

  return `
Create a clean LGCSE / IGCSE Biology exam-style diagram.

SUBJECT:
${args.subject || "Biology"}

TOPIC:
${args.topic || "Not specified"}

SUBTOPIC:
${args.subtopic || "Not specified"}

QUESTION TEXT:
${args.questionText || "Not specified"}

DIAGRAM REQUEST:
${args.prompt}

${labelRule}

STYLE RULES:
- White background.
- Black or dark grey scientific line art.
- Clean textbook/exam-paper style.
- Large centered diagram.
- No tiny unreadable drawing.
- No colourful random rectangles.
- No decorative art.
- No 3D cartoon style.
- No dark background.
- No watermark.
- No long paragraphs inside the image.
- No title taking too much space.
- Use arrows or pointer lines clearly.
- Make the diagram readable on a phone screen.
- Make the drawing accurate for the requested biology concept.
- Do not default to a plant cell or animal cell unless the request is actually about cells.
- If the request is about enzymes, draw enzyme/substrate/action diagrams.
- If the request is about organs, draw the organ/system.
- If the request is about classification, draw a clean classification diagram/table-like visual.
- If the request is about a process, draw a flow/process diagram.
- If the request is about a graph, draw a clear graph with axes.
- The image must be useful directly above an exam question saying "The diagram above shows..."

IMPORTANT:
Generate the actual educational diagram only.
`;
}

async function generateImage(prompt: string) {
  const apiKey = Deno.env.get("IMAGE_API_KEY") || Deno.env.get("OPENAI_API_KEY");
  const apiUrl = Deno.env.get("IMAGE_API_URL") || "https://api.openai.com/v1/images/generations";
  const model = Deno.env.get("IMAGE_MODEL") || "gpt-image-1";

  if (!apiKey) {
    throw new Error("Missing IMAGE_API_KEY or OPENAI_API_KEY.");
  }

  const payload = {
    model,
    prompt,
    size: "1536x1024",
    quality: "high",
    response_format: "b64_json",
  };

  let response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  let data = await response.json().catch(() => ({}));

  // Some image endpoints reject response_format.
  // Retry without it.
  if (
    !response.ok &&
    String(data?.error?.message || "")
      .toLowerCase()
      .includes("response_format")
  ) {
    const retryPayload = {
      model,
      prompt,
      size: "1536x1024",
      quality: "high",
    };

    response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(retryPayload),
    });

    data = await response.json().catch(() => ({}));
  }

  if (!response.ok) {
    console.error("Image generation error:", data);
    throw new Error(data?.error?.message || `Image generation failed with status ${response.status}`);
  }

  const first = data?.data?.[0];

  if (first?.b64_json) {
    return base64ToBytes(first.b64_json);
  }

  if (first?.url) {
    const imageResponse = await fetch(first.url);
    if (!imageResponse.ok) {
      throw new Error("Image URL was returned, but download failed.");
    }

    const arrayBuffer = await imageResponse.arrayBuffer();
    return new Uint8Array(arrayBuffer);
  }

  throw new Error("Image API returned no usable image.");
}

async function getCurrentUser(admin: any, authHeader: string) {
  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user },
    error,
  } = await admin.auth.getUser(token);

  if (error) {
    console.error("Auth error:", error.message);
    return null;
  }

  return user;
}

async function checkAdminAccess(admin: any, user: any) {
  const email = user.email?.toLowerCase() || "";

  const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);

  const roleSet = new Set((roles || []).map((r: any) => r.role));

  const allowed =
    email === SUPER_ADMIN_EMAIL ||
    profile?.role === "admin" ||
    profile?.role === "super_admin" ||
    profile?.role === "content_editor" ||
    profile?.role === "visuals_editor" ||
    roleSet.has("admin") ||
    roleSet.has("super_admin") ||
    roleSet.has("content_editor") ||
    roleSet.has("visuals_editor");

  return {
    allowed,
    email,
    profileRole: profile?.role || null,
    roles: [...roleSet],
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { error: "Unauthorized: missing auth header" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
      },
    });

    const user = await getCurrentUser(admin, authHeader);

    if (!user) {
      return json(401, { error: "Unauthorized: invalid user" });
    }

    const access = await checkAdminAccess(admin, user);

    if (!access.allowed) {
      return json(403, {
        error: "Forbidden: admin or visuals editor access required.",
        email: access.email,
        profileRole: access.profileRole,
        roles: access.roles,
      });
    }

    const body = (await req.json().catch(() => ({}))) as GenerateDiagramBody;

    const prompt = clean(body.prompt);
    const subject = clean(body.subject);
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);
    const questionText = clean(body.questionText || body.question_text);
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) {
      return json(400, { error: "Missing diagram prompt." });
    }

    if (prompt.length > 2500) {
      return json(400, {
        error: "Diagram prompt is too long. Keep it below 2500 characters.",
      });
    }

    const fallbackLetterText = `${prompt} ${questionText}`;
    const labelLetters = normalizeLetters(body.labelLetters || body.label_letters, fallbackLetterText);

    const cacheKey = [subject, topic, subtopic, prompt, questionText, labelLetters.join(","), "ai-image-only-v1"]
      .join("|")
      .toLowerCase();

    const promptHash = await sha256(cacheKey);

    if (!forceRegenerate) {
      const { data: cached, error: cacheError } = await admin
        .from("diagram_images")
        .select("image_url, provider, title, description, visual_type, labels")
        .eq("prompt_hash", promptHash)
        .maybeSingle();

      if (cacheError) {
        console.error("Cache check error:", cacheError.message);
      }

      if (cached?.image_url && cached.visual_type === "ai_image" && !isLikelyOldSvgOrTemplateUrl(cached.image_url)) {
        return json(200, {
          imageUrl: cached.image_url,
          svgCode: "",
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || subtopic || topic || "Diagram",
          description: cached.description || prompt,
          visualType: "ai_image",
          labels: cached.labels || labelLetters,
        });
      }
    }

    const imagePrompt = buildAiDiagramPrompt({
      prompt,
      subject,
      topic,
      subtopic,
      questionText,
      labelLetters,
    });

    const imageBytes = await generateImage(imagePrompt);

    const filePath = `generated/${promptHash}-${Date.now()}.png`;

    const imageUrl = await uploadPngImage({
      supabase: admin,
      bytes: imageBytes,
      filePath,
    });

    const title = subtopic || topic || "AI Diagram";
    const description = prompt;

    await admin.from("diagram_images").upsert(
      {
        prompt_hash: promptHash,
        prompt,
        image_url: imageUrl,
        svg_code: "",
        provider: Deno.env.get("IMAGE_MODEL") || "gpt-image-1",
        title,
        description,
        visual_type: "ai_image",
        labels: labelLetters,
        subject: subject || null,
        topic: topic || null,
        subtopic: subtopic || null,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "prompt_hash",
      },
    );

    if (saveToVisuals && subject && topic && subtopic) {
      const { error: visualSaveError } = await admin.from("zscribe_visuals").insert({
        subject,
        topic,
        subtopic,
        visual_type: "ai_image",
        title,
        description,
        svg_code: "",
        image_url: imageUrl,
        labels: labelLetters,
        status: "needs_review",
        generated_by_provider: Deno.env.get("IMAGE_MODEL") || "gpt-image-1",
        created_by: user.id,
        updated_at: new Date().toISOString(),
      });

      if (visualSaveError) {
        console.error("zscribe_visuals save error:", visualSaveError.message);
      }
    }

    return json(200, {
      imageUrl,
      svgCode: "",
      cached: false,
      provider: Deno.env.get("IMAGE_MODEL") || "gpt-image-1",
      title,
      description,
      visualType: "ai_image",
      labels: labelLetters,
    });
  } catch (e) {
    console.error("generate-diagram error:", e);

    return json(500, {
      error: e instanceof Error ? e.message : "Unknown diagram generation error.",
    });
  }
});
