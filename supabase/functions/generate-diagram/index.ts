/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";
const BUCKET_NAME = "diagram-images";

type ImageResult = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
};

function clean(value: unknown) {
  return String(value || "").trim();
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);

  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeReferenceText(text: string) {
  return clean(text)
    .replace(/\bdiagram below\b/gi, "diagram above")
    .replace(/\bimage below\b/gi, "image above")
    .replace(/\bfigure below\b/gi, "figure above")
    .replace(/\bvisual below\b/gi, "visual above")
    .replace(/\btable below\b/gi, "table above")
    .replace(/\bdiagram shown below\b/gi, "diagram shown above")
    .replace(/\bimage shown below\b/gi, "image shown above")
    .replace(/\bfigure shown below\b/gi, "figure shown above")
    .replace(/\btable shown below\b/gi, "table shown above")
    .replace(/\bdiagram given below\b/gi, "diagram given above")
    .replace(/\bimage given below\b/gi, "image given above")
    .replace(/\bfigure given below\b/gi, "figure given above")
    .replace(/\btable given below\b/gi, "table given above");
}

function extractRequestedLetters(prompt: string) {
  const text = prompt.toUpperCase();

  const explicit = text.match(/\b(?:LABEL|LABELLED|LABELED)\s+([A-Z](?:\s*,\s*[A-Z]|\s+AND\s+[A-Z]|\s+[A-Z]){1,8})/);

  if (!explicit) return [];

  const letters = explicit[1].match(/[A-Z]/g) || [];

  return [...new Set(letters)].filter((x) => x.length === 1).slice(0, 10);
}

function buildExamImagePrompt(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  visualType: string;
}) {
  const basePrompt = normalizeReferenceText(args.prompt);
  const letters = extractRequestedLetters(basePrompt);

  const labelRule =
    letters.length > 0
      ? `The question asks for letter labels. Put ONLY these letters on the diagram: ${letters.join(
          ", ",
        )}. Do NOT write the actual names of the parts next to those letters.`
      : `If labels are needed, use clear short labels. If the question asks for letters, use letters only.`;

  return `
Create a clean LGCSE Biology exam diagram.

Subject: ${args.subject || "Biology"}
Topic: ${args.topic || "Not specified"}
Subtopic: ${args.subtopic || "Not specified"}
Visual type: ${args.visualType || "ai_image"}

Diagram request:
${basePrompt}

Hard requirements:
- Make it look like a real school exam diagram, not a colourful poster.
- Use a white background.
- Use clean black or dark grey line art.
- Keep it centred and large. Do not leave huge empty spaces.
- Make the diagram readable on a phone screen.
- Use simple exam-style shapes, arrows, label lines, and labels.
- Do not add paragraphs of explanation inside the image.
- Do not add watermarks, logos, signatures, borders, or decorations.
- Do not use cartoon characters.
- Do not use 3D realistic photos.
- Do not draw an animal cell unless the prompt specifically asks for an animal cell.
- Do not draw a plant cell unless the prompt specifically asks for a plant cell.
- Make the diagram match the exact request, not a generic cell template.
- Biology facts must be syllabus-safe and scientifically correct.
- ${labelRule}

Output should be one clean educational diagram only.
`.trim();
}

async function ensureBucket(supabase: any, bucketName: string) {
  const { data: buckets, error: listError } = await supabase.storage.listBuckets();

  if (listError) {
    console.error("Could not list buckets:", listError.message);
    return;
  }

  const exists = buckets?.some((bucket: any) => bucket.name === bucketName);

  if (exists) return;

  const { error: createError } = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 10 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

function base64ToBytes(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function uploadBase64Image(args: { supabase: any; base64: string; mimeType: string; hash: string }) {
  await ensureBucket(args.supabase, BUCKET_NAME);

  const ext = args.mimeType.includes("webp")
    ? "webp"
    : args.mimeType.includes("jpeg") || args.mimeType.includes("jpg")
      ? "jpg"
      : "png";

  const filePath = `ai-generated/${args.hash}.${ext}`;
  const bytes = base64ToBytes(args.base64);

  const { error: uploadError } = await args.supabase.storage.from(BUCKET_NAME).upload(filePath, bytes, {
    contentType: args.mimeType,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Image upload failed: ${uploadError.message}`);
  }

  const { data } = args.supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);

  if (!data?.publicUrl) {
    throw new Error("Could not get public URL for uploaded AI diagram.");
  }

  return data.publicUrl;
}

async function getCurrentUser(admin: any, authHeader: string) {
  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user },
  } = await admin.auth.getUser(token);

  return user;
}

async function isVisualEditor(admin: any, user: any) {
  const email = user.email?.toLowerCase() || "";

  const { data: profile } = await admin.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", user.id);

  const roles = new Set((roleRows || []).map((r: any) => r.role));

  const allowed =
    email === SUPER_ADMIN_EMAIL ||
    profile?.role === "admin" ||
    profile?.role === "super_admin" ||
    profile?.role === "content_editor" ||
    profile?.role === "visuals_editor" ||
    roles.has("admin") ||
    roles.has("super_admin") ||
    roles.has("content_editor") ||
    roles.has("visuals_editor");

  return {
    allowed,
    email,
    profileRole: profile?.role || null,
  };
}

async function generateWithOpenAI(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set.");
  }

  const model = Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1";

  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      size: Deno.env.get("OPENAI_IMAGE_SIZE") || "1024x1024",
      n: 1,
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(`OpenAI image generation failed ${res.status}: ${JSON.stringify(data)}`);
  }

  const b64 = data?.data?.[0]?.b64_json;

  if (b64) {
    return {
      base64: b64,
      mimeType: "image/png",
      provider: "openai",
      model,
    };
  }

  const imageUrl = data?.data?.[0]?.url;

  if (imageUrl) {
    const imageRes = await fetch(imageUrl);
    const arrayBuffer = await imageRes.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);

    return {
      base64: btoa(binary),
      mimeType: imageRes.headers.get("content-type") || "image/png",
      provider: "openai",
      model,
    };
  }

  throw new Error("OpenAI returned no image data.");
}

async function generateWithGemini(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY");

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY or GOOGLE_API_KEY is not set.");
  }

  const model = Deno.env.get("GEMINI_IMAGE_MODEL") || "gemini-3.1-flash-image-preview";

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
      },
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(`Gemini image generation failed ${res.status}: ${JSON.stringify(data)}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];

  for (const part of parts) {
    const inlineData = part?.inlineData || part?.inline_data;

    if (inlineData?.data) {
      return {
        base64: inlineData.data,
        mimeType: inlineData.mimeType || inlineData.mime_type || "image/png",
        provider: "gemini",
        model,
      };
    }
  }

  throw new Error("Gemini returned no image data.");
}

async function generateAiImage(prompt: string): Promise<ImageResult> {
  const priority = clean(Deno.env.get("IMAGE_PROVIDER_PRIORITY") || "openai,gemini")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  const errors: string[] = [];

  for (const provider of priority) {
    try {
      if (provider === "openai") return await generateWithOpenAI(prompt);
      if (provider === "gemini") return await generateWithGemini(prompt);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`${provider} image generation failed:`, msg);
      errors.push(`${provider}: ${msg}`);
    }
  }

  throw new Error(`All image providers failed. ${errors.join(" | ")}`);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, { success: false, error: "Unauthorized: missing auth header" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, {
        success: false,
        error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const user = await getCurrentUser(admin, authHeader);

    if (!user) {
      return json(401, { success: false, error: "Unauthorized: invalid user" });
    }

    const permission = await isVisualEditor(admin, user);

    if (!permission.allowed) {
      return json(403, {
        success: false,
        error: "Forbidden: admin or visuals editor access required",
        email: permission.email,
        profile_role: permission.profileRole,
      });
    }

    const body = await req.json().catch(() => ({}));

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const visualType = clean(body.visualType || body.visual_type || "ai_image") || "ai_image";
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) {
      return json(400, { success: false, error: "Missing or invalid prompt." });
    }

    if (prompt.length > 3000) {
      return json(400, { success: false, error: "Prompt too long. Keep it below 3000 characters." });
    }

    const finalPrompt = buildExamImagePrompt({
      prompt,
      subject,
      topic,
      subtopic,
      visualType,
    });

    const hash = await sha256(
      `${subject || ""}|${topic || ""}|${subtopic || ""}|ai_image|${finalPrompt}`.toLowerCase(),
    );

    if (!forceRegenerate) {
      const { data: cached } = await admin
        .from("diagram_images")
        .select("image_url, provider, title, description, visual_type, labels")
        .eq("prompt_hash", hash)
        .eq("visual_type", "ai_image")
        .maybeSingle();

      if (cached?.image_url) {
        return json(200, {
          success: true,
          cached: true,
          imageUrl: cached.image_url,
          svgCode: "",
          provider: cached.provider || "cache",
          visualType: "ai_image",
          title: cached.title || subtopic || topic || "AI diagram",
          description: cached.description || prompt,
          labels: cached.labels || [],
        });
      }
    }

    const aiImage = await generateAiImage(finalPrompt);

    const imageUrl = await uploadBase64Image({
      supabase: admin,
      base64: aiImage.base64,
      mimeType: aiImage.mimeType,
      hash: forceRegenerate ? `${hash}-${Date.now()}` : hash,
    });

    const title = subtopic || topic || "AI diagram";
    const description = prompt;

    await admin.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
        svg_code: "",
        provider: aiImage.provider,
        title,
        description,
        visual_type: "ai_image",
        labels: [],
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "prompt_hash" },
    );

    if (saveToVisuals && subject && topic && subtopic) {
      await admin
        .from("zscribe_visuals")
        .insert({
          subject,
          topic,
          subtopic,
          visual_type: "ai_image",
          title,
          description,
          svg_code: "",
          image_url: imageUrl,
          labels: [],
          status: "needs_review",
          generated_by_provider: aiImage.provider,
          created_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) console.error("Could not save zscribe_visuals:", error.message);
        });
    }

    return json(200, {
      success: true,
      cached: false,
      imageUrl,
      svgCode: "",
      provider: aiImage.provider,
      model: aiImage.model,
      visualType: "ai_image",
      title,
      description,
      labels: [],
    });
  } catch (e) {
    console.error("generate-diagram error:", e);

    return json(500, {
      success: false,
      error: e instanceof Error ? e.message : "Unknown error",
      fallback: false,
      message: "AI image generation failed. No SVG/template fallback was used.",
    });
  }
});
