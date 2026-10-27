/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { buildCloudflareDiagramPrompt } from "./cloudflare-prompt.ts";
import { canRunAutonomous } from "../_shared/autonomy.ts";
import { geminiAvailable, geminiImageJson } from "../_shared/gemini.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";
const SUPER_ADMIN_USER_ID = "8da191ec-54c8-4d9d-a6fc-28bbd5c47a54";
const BUCKET_NAME = "diagram-images";
const AI_FOLDER = "ai-generated";
const AUTO_IMAGE_PROVIDERS = ["cloudflare"];
const LOVABLE_IMAGE_PAUSED_UNTIL = Date.UTC(2026, 10, 1);

function isLovableImagePaused() {
  return Date.now() < LOVABLE_IMAGE_PAUSED_UNTIL;
}

type ImageResult = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
};

type RequestBody = {
  paperFigure?: { text: string; subject: string };
  autonomous?: boolean;
  prompt?: string;
  subject?: string;
  topic?: string;
  subtopic?: string;
  visualType?: string;
  visual_type?: string;
  questionText?: string;
  question_text?: string;
  labelLetters?: string[];
  visual_labels?: string[];
  forceRegenerate?: boolean;
  force?: boolean;
  saveToVisuals?: boolean;
  /** Student-safe mode: draw the missing figure for one stored question. */
  figureFor?: { table?: string; id?: string };
  batchMissingFigures?: boolean;
  /** Re-check existing figures with Gemini vision and regenerate the ones that don't fit. */
  reviewExistingFigures?: boolean;
  monitorFigures?: boolean;
  limit?: number;
  excludeIds?: string[];
};

const FIGURE_TABLES: Record<string, { textCols: string; imageCol: string }> = {
  assessment_objects: { textCols: "subject, topic, subtopic, title, scenario, figure_image_url", imageCol: "figure_image_url" },
  zscribe_questions: { textCols: "subject, topic, subtopic, question_stem, question_text, visual_prompt, visual_image_url, image_url, stem_visual_image_url", imageCol: "visual_image_url" },
};

function clean(value: unknown) {
  return String(value ?? "").trim();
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

function parseProviderPriority(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((x) => clean(x).toLowerCase()).filter(Boolean);
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.map((x) => clean(x).toLowerCase()).filter(Boolean);
      }
    } catch {
      // continue
    }

    return value
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
  }

  return [];
}

function normalizeProviderName(provider: string) {
  const p = provider.toLowerCase().trim();

  if (["ai", "ai_api", "ai-api", "router", "image_router", "internal", "ai_route"].includes(p)) return "ai_api";
  if (["openai", "gpt", "chatgpt"].includes(p)) return "openai";
  if (["gemini", "google", "google_ai", "google-ai"].includes(p)) return "gemini";
  if (["stability", "stability_ai", "stability-ai"].includes(p)) return "stability";
  if (["replicate"].includes(p)) return "replicate";
  if (["together", "together_ai", "together-ai"].includes(p)) return "together";
  if (["cloudflare", "cf", "workers_ai", "cloudflare_ai"].includes(p)) return "cloudflare";
  if (["huggingface", "hugging_face", "hf"].includes(p)) return "huggingface";
  if (["lovable"].includes(p)) return "lovable";

  return p;
}

function isImageProvider(provider: string) {
  return ["ai_api", "openai", "gemini", "stability", "replicate", "together", "cloudflare", "huggingface", "lovable"].includes(
    normalizeProviderName(provider),
  );
}

async function getProviderPriority(admin: any) {
  const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

  const envPriority = parseProviderPriority(Deno.env.get("IMAGE_PROVIDER_PRIORITY"));

  const dbImagePriority = parseProviderPriority(
    settings?.default_image_provider_priority || settings?.image_provider_priority,
  );

  const dbDefaultPriority = parseProviderPriority(settings?.default_provider_priority);

  const raw =
    envPriority.length > 0
      ? envPriority
      : dbImagePriority.length > 0
        ? dbImagePriority
        : dbDefaultPriority.length > 0
          ? ["ai_api", ...dbDefaultPriority]
          : ["cloudflare", "lovable", "ai_api", "openai", "gemini", "replicate", "together", "huggingface"];

  const supported = raw.map(normalizeProviderName).filter(isImageProvider);
  const available = supported.filter((provider) => provider !== "lovable" || !isLovableImagePaused());
  if (!isLovableImagePaused()) available.push("lovable");
  return [...new Set([...available, ...AUTO_IMAGE_PROVIDERS])];
}

async function getEnabledProviderMap(admin: any) {
  const { data: statusRows } = await admin.from("ai_provider_status").select("provider, enabled, cooldown_until");

  const now = Date.now();
  const enabledMap = new Map<string, boolean>();

  (statusRows ?? []).forEach((r: any) => {
    const provider = normalizeProviderName(clean(r.provider));
    const coolingDown = Boolean(r.cooldown_until) && new Date(r.cooldown_until).getTime() >= now;
    const enabled = AUTO_IMAGE_PROVIDERS.includes(provider) || (Boolean(r.enabled) && !coolingDown);
    enabledMap.set(provider, enabled);
  });

  return enabledMap;
}

function providerIsEnabled(provider: string, enabledMap: Map<string, boolean>) {
  const p = normalizeProviderName(provider);

  if (!enabledMap.has(p)) return true;

  return enabledMap.get(p) === true;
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
    .replace(/\btable given below\b/gi, "table given above")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\s*(Visual|Diagram|Image|Figure)\s*[:\-][^\]]*\]/gi, "")
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeLetters(value: unknown) {
  if (!Array.isArray(value)) return [];

  return [...new Set(value.map((x) => clean(x).toUpperCase()).filter((x) => /^[A-H]$/.test(x)))].slice(0, 8);
}

function extractRequestedLetters(text: string) {
  const source = String(text || "").toUpperCase();

  const rangeMatch = source.match(
    /\b(?:LABEL|LABELLED|LABELED|PARTS?|LETTERS?|STRUCTURES?)\s+(?:FROM\s+)?([A-H])\s*(?:TO|-|–)\s*([A-H])\b/,
  );

  if (rangeMatch) {
    const start = rangeMatch[1].charCodeAt(0);
    const end = rangeMatch[2].charCodeAt(0);
    const letters: string[] = [];

    for (let code = Math.min(start, end); code <= Math.max(start, end); code++) {
      letters.push(String.fromCharCode(code));
    }

    return letters.slice(0, 8);
  }

  const listMatch = source.match(
    /\b(?:LABEL|LABELLED|LABELED|PARTS?|LETTERS?|STRUCTURES?)\s+((?:[A-H]\s*(?:,|AND|&)?\s*){2,})/,
  );

  if (listMatch) {
    const letters = listMatch[1].match(/\b[A-H]\b/g) || [];
    return [...new Set(letters)].slice(0, 8);
  }

  const simpleLetters = source.match(/\b[A-H]\b/g) || [];

  if (
    /\bLABEL|LABELLED|LABELED|PART|PARTS|LETTER|LETTERS|STRUCTURE|STRUCTURES\b/.test(source) &&
    simpleLetters.length >= 2
  ) {
    return [...new Set(simpleLetters)].slice(0, 8);
  }

  return [];
}

function getFinalLabelLetters(args: { explicitLetters: unknown; prompt: string; questionText: string }) {
  const fromBody = normalizeLetters(args.explicitLetters);
  if (fromBody.length > 0) return fromBody;

  return extractRequestedLetters(`${args.prompt}\n${args.questionText}`);
}

function isBadImageUrl(url: string) {
  const u = clean(url).toLowerCase();

  return (
    !u ||
    u.includes("/generated/") ||
    u.endsWith(".svg") ||
    u.includes(".svg?") ||
    u.includes("image/svg") ||
    u.includes("base64") ||
    u.includes("placeholder")
  );
}

function buildExamImagePrompt(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  visualType: string;
  questionText: string;
  labelLetters: string[];
}) {
  const basePrompt = normalizeReferenceText(args.prompt);
  const questionText = normalizeReferenceText(args.questionText);
  const visualContext = `${args.topic || ""} ${args.subtopic || ""} ${args.visualType} ${basePrompt} ${questionText}`;
  const useGeographicColor =
    args.subject?.trim().toLowerCase() === "geography" ||
    /\b(maps?|choropleth|topographic|weather map|location map)\b/i.test(visualContext);

  const labelRule =
    args.labelLetters.length > 0
      ? `The question asks for letter labels. Put ONLY these letters on the diagram: ${args.labelLetters.join(
          ", ",
        )}. Do NOT write the real names of those labelled parts next to the letters. The real names belong in the mark scheme only.`
      : "Use labels only if the prompt needs them. Keep labels short and readable.";

  const colorRule = useGeographicColor
    ? "Use restrained, exam-appropriate colour only where it helps distinguish geographic regions or map features. Keep outlines and labels black or dark grey, with a white background. Do not use decorative or poster-like colours."
    : "Use strict black-and-white or grayscale only. Do NOT use colour anywhere; keep the background white and all line art, shading, and labels black or grey.";

  return `
Create ONE clean LGCSE ${args.subject || "school"} exam diagram as a normal AI-generated image.

Subject: ${args.subject || "Biology"}
Topic: ${args.topic || "Not specified"}
Subtopic: ${args.subtopic || "Not specified"}
Visual type: ${args.visualType || "ai_image"}

Question text, if available:
${questionText || "No question text provided."}

Diagram request:
${basePrompt}

Hard requirements:
- Generate a real AI image only.
- Do NOT generate SVG.
- Do NOT generate code.
- Do NOT make a reusable template.
- Match the exact requested diagram.
- White background.
- ${colorRule}
- Large centred diagram.
- Readable on a phone screen.
- Simple school-exam style.
- Use clear arrows or leader lines where useful.
- No decorative poster design.
- No 3D realistic photos.
- No cartoons.
- No watermark, logo, signature, border, or decoration.
- No paragraphs of explanation inside the image.
- Scientifically accurate for LGCSE/IGCSE Biology.
- ${labelRule}

Output one clean educational diagram only.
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

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

async function uploadBase64Image(args: { supabase: any; base64: string; mimeType: string; hash: string }) {
  await ensureBucket(args.supabase, BUCKET_NAME);

  const mime = clean(args.mimeType).toLowerCase() || "image/png";

  if (mime.includes("svg")) {
    throw new Error("Refused to upload SVG. AI image generation must return PNG, JPEG, or WEBP.");
  }

  const ext = mime.includes("webp") ? "webp" : mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";

  const filePath = `${AI_FOLDER}/${args.hash}.${ext}`;
  const bytes = base64ToBytes(args.base64);

  const { error: uploadError } = await args.supabase.storage.from(BUCKET_NAME).upload(filePath, bytes, {
    contentType: mime,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Image upload failed: ${uploadError.message}`);
  }

  const { data } = args.supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);

  if (!data?.publicUrl) {
    throw new Error("Could not get public URL for uploaded AI diagram.");
  }

  if (isBadImageUrl(data.publicUrl)) {
    throw new Error(`Generated image URL is invalid or looks like an old template URL: ${data.publicUrl}`);
  }

  return data.publicUrl;
}

async function downloadImageToBase64(url: string, provider: string, model: string): Promise<ImageResult> {
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Could not download image from ${provider}: ${res.status}`);
  }

  const mimeType = res.headers.get("content-type") || "image/png";

  if (mimeType.toLowerCase().includes("svg")) {
    throw new Error(`${provider} returned SVG. Refused.`);
  }

  const arrayBuffer = await res.arrayBuffer();

  return {
    base64: bytesToBase64(new Uint8Array(arrayBuffer)),
    mimeType,
    provider,
    model,
  };
}

async function getCurrentUser(admin: any, authHeader: string) {
  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user },
  } = await admin.auth.getUser(token);

  return user;
}

async function isVisualEditor(admin: any, user: any, requiredPermissions: string[] = ["visuals_studio.generate", "visuals_studio.edit"]) {
  const email = (user.email || "").toLowerCase().trim();
  if (user.id === SUPER_ADMIN_USER_ID || (email && email === SUPER_ADMIN_EMAIL.toLowerCase().trim())) {
    return { allowed: true, email, profileRole: "super_admin" };
  }

  const [{ data: roleRows }, { data: permissionRows }] = await Promise.all([
    admin.from("user_roles").select("role").eq("user_id", user.id),
    admin.from("user_permissions").select("permission_key").eq("user_id", user.id).eq("active", true),
  ]);

  const roles = new Set((roleRows || []).map((r: any) => r.role));
  const permissions = new Set((permissionRows || []).map((permission: any) => permission.permission_key));
  const allowedByRole =
    roles.has("admin") ||
    roles.has("super_admin") ||
    roles.has("content_editor") ||
    roles.has("visuals_editor");
  const allowed = allowedByRole || requiredPermissions.some((permission) => permissions.has(permission));

  return {
    allowed,
    email,
    profileRole: roles.has("super_admin") ? "super_admin" : roles.has("admin") ? "admin" : null,
  };
}

function getAiApiRouteUrls(supabaseUrl: string) {
  const urls: string[] = [];

  const directUrl = clean(Deno.env.get("AI_IMAGE_API_ROUTE_URL"));

  if (directUrl) urls.push(directUrl);

  const envFunctionName = clean(Deno.env.get("AI_IMAGE_FUNCTION_NAME"));

  if (envFunctionName) {
    urls.push(`${supabaseUrl}/functions/v1/${envFunctionName}`);
  }

  urls.push(`${supabaseUrl}/functions/v1/ai-api`);
  urls.push(`${supabaseUrl}/functions/v1/ai-router`);
  urls.push(`${supabaseUrl}/functions/v1/ai`);

  return [...new Set(urls)];
}

function extractImageFromAiRouteResponse(data: any) {
  const base64 =
    clean(data?.base64) ||
    clean(data?.b64_json) ||
    clean(data?.imageBase64) ||
    clean(data?.image_base64) ||
    clean(data?.data?.[0]?.b64_json) ||
    clean(data?.output?.base64) ||
    clean(data?.result?.base64);

  const imageUrl =
    clean(data?.imageUrl) ||
    clean(data?.image_url) ||
    clean(data?.url) ||
    clean(data?.data?.[0]?.url) ||
    clean(Array.isArray(data?.output) ? data.output[0] : data?.output) ||
    clean(data?.result?.imageUrl) ||
    clean(data?.result?.image_url);

  const mimeType =
    clean(data?.mimeType) ||
    clean(data?.mime_type) ||
    clean(data?.output?.mimeType) ||
    clean(data?.result?.mimeType) ||
    "image/png";

  const provider = clean(data?.provider) || clean(data?.usedProvider) || clean(data?.used_provider) || "ai_api";
  const model = clean(data?.model) || clean(data?.usedModel) || clean(data?.used_model) || "ai_api";

  return { base64, imageUrl, mimeType, provider, model };
}

async function generateWithAiApiRoute(args: {
  supabaseUrl: string;
  serviceRoleKey: string;
  authHeader: string;
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  questionText: string;
  labelLetters: string[];
}): Promise<ImageResult> {
  const urls = getAiApiRouteUrls(args.supabaseUrl);
  const errors: string[] = [];

  const payload = {
    task: "image_generation",
    type: "image_generation",
    mode: "ai_image",
    imageOnly: true,
    image_only: true,
    noSvg: true,
    no_svg: true,

    prompt: args.prompt,
    input: args.prompt,

    subject: args.subject,
    topic: args.topic,
    subtopic: args.subtopic,
    questionText: args.questionText,
    question_text: args.questionText,
    labelLetters: args.labelLetters,
    visual_labels: args.labelLetters,

    messages: [
      {
        role: "system",
        content:
          "You generate real image outputs only. Return PNG/JPEG/WEBP image data or an image URL. Never return SVG or code.",
      },
      {
        role: "user",
        content: args.prompt,
      },
    ],
  };

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: args.authHeader,
          apikey: args.serviceRoleKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.error) {
        throw new Error(data?.error || `route failed with status ${res.status}`);
      }

      const extracted = extractImageFromAiRouteResponse(data);

      if (extracted.base64) {
        if (extracted.mimeType.toLowerCase().includes("svg")) {
          throw new Error("AI API route returned SVG. Refused.");
        }

        return {
          base64: extracted.base64,
          mimeType: extracted.mimeType,
          provider: extracted.provider,
          model: extracted.model,
        };
      }

      if (extracted.imageUrl) {
        if (isBadImageUrl(extracted.imageUrl)) {
          throw new Error("AI API route returned an invalid SVG/template image URL.");
        }

        return await downloadImageToBase64(extracted.imageUrl, extracted.provider, extracted.model);
      }

      throw new Error("AI API route returned no image data.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${url}: ${msg}`);
      console.error("AI API image route failed:", url, msg);
    }
  }

  throw new Error(`AI API route failed. ${errors.join(" | ")}`);
}

async function generateWithOpenAI(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set.");
  }

  const model = Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1";
  const size = Deno.env.get("OPENAI_IMAGE_SIZE") || "1024x1024";

  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      size,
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
    return await downloadImageToBase64(imageUrl, "openai", model);
  }

  throw new Error("OpenAI returned no image data.");
}

async function generateWithGemini(prompt: string): Promise<ImageResult> {
  const apiKey =
    Deno.env.get("GEMINI_API_KEY") ||
    Deno.env.get("Gemini_API_Key") ||
    Deno.env.get("Germini_API_KEY") ||
    Deno.env.get("GOOGLE_API_KEY");

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY or GOOGLE_API_KEY is not set.");
  }

  const model = Deno.env.get("GEMINI_IMAGE_MODEL") || "gemini-2.0-flash-preview-image-generation";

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
      const mimeType = inlineData.mimeType || inlineData.mime_type || "image/png";

      if (String(mimeType).toLowerCase().includes("svg")) {
        throw new Error("Gemini returned SVG. Refused.");
      }

      return {
        base64: inlineData.data,
        mimeType,
        provider: "gemini",
        model,
      };
    }
  }

  throw new Error("Gemini returned no image data.");
}

async function generateWithStability(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("STABILITY_API_KEY");

  if (!apiKey) {
    throw new Error("STABILITY_API_KEY is not set.");
  }

  const model = Deno.env.get("STABILITY_IMAGE_MODEL") || "stable-image-core";

  const form = new FormData();
  form.append("prompt", prompt);
  form.append("output_format", "png");
  form.append("aspect_ratio", "1:1");

  const res = await fetch("https://api.stability.ai/v2beta/stable-image/generate/core", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "image/*",
    },
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Stability image generation failed ${res.status}: ${text}`);
  }

  const mimeType = res.headers.get("content-type") || "image/png";

  if (mimeType.toLowerCase().includes("svg")) {
    throw new Error("Stability returned SVG. Refused.");
  }

  const arrayBuffer = await res.arrayBuffer();

  return {
    base64: bytesToBase64(new Uint8Array(arrayBuffer)),
    mimeType,
    provider: "stability",
    model,
  };
}

async function generateWithCloudflare(prompt: string): Promise<ImageResult> {
  type CloudflareCredential = { accountId: string; apiToken: string };
  const credentials = [
    {
      accountId: Deno.env.get("CLOUDFLARE_ACCOUNT_ID"),
      apiToken: Deno.env.get("CLOUDFLARE_AI_IMAGE_GENERATOR") || Deno.env.get("CLOUDFLARE_AI_TOKEN"),
    },
    {
      accountId: Deno.env.get("CLOUDFLARE_ACCOUNT_ID2"),
      apiToken: Deno.env.get("CLOUDFLARE_AI_IMAGE_GENERATOR2"),
    },
    {
      accountId: Deno.env.get("CLOUDFLARE_ID3"),
      apiToken: Deno.env.get("CLOUDFLARE_IMAGE_GENERATOR_API_3"),
    },
    {
      accountId: Deno.env.get("CLOUDFLARE_ID4"),
      apiToken: Deno.env.get("CLOUDFLARE_IMAGE_GENERATOR_API_4"),
    },
    {
      accountId: Deno.env.get("CLOUDFLARE_ID5"),
      apiToken: Deno.env.get("CLOUDFLARE_IMAGE_GENERATOR_API_5"),
    },
    {
      accountId: Deno.env.get("CLOUDFLARE_ID6"),
      apiToken: Deno.env.get("CLOUDFLARE_IMAGE_GENERATOR_API_6"),
    },
  ].filter((credential): credential is CloudflareCredential => Boolean(credential.accountId && credential.apiToken));

  if (credentials.length === 0) {
    throw new Error(
      "Cloudflare credentials missing. Expected CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_IMAGE_GENERATOR (or CLOUDFLARE_AI_TOKEN).",
    );
  }

  const model = "@cf/black-forest-labs/flux-1-schnell";
  const fluxPrompt = buildCloudflareDiagramPrompt(prompt);
  let lastError: Error | null = null;

  for (let i = 0; i < credentials.length; i++) {
    const { accountId, apiToken } = credentials[i];
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt: fluxPrompt, steps: 4 }),
      });

      const contentType = (res.headers.get("content-type") || "").toLowerCase();

      if (!res.ok) {
        const responseText = await res.text().catch(() => "");
        let details = responseText;
        if (contentType.includes("json")) {
          try {
            const data = JSON.parse(responseText);
            details = data?.errors?.map((error: any) => error.message).filter(Boolean).join("; ") ||
              data?.message || JSON.stringify(data);
          } catch {
            // Keep the original response text when the error body is malformed JSON.
          }
        }
        throw new Error(`Account ${i + 1} failed ${res.status}: ${details || res.statusText}`);
      }

      if (contentType.startsWith("image/") || contentType.includes("application/octet-stream")) {
        const arrayBuffer = await res.arrayBuffer();
        return {
          base64: bytesToBase64(new Uint8Array(arrayBuffer)),
          mimeType: "image/jpeg",
          provider: "cloudflare",
          model,
        };
      }

      if (contentType.includes("json")) {
        const data = await res.json().catch(() => ({}));
        const base64 = clean(data?.result?.image || data?.image);
        if (base64) {
          return { base64, mimeType: "image/jpeg", provider: "cloudflare", model };
        }
        throw new Error(`Account ${i + 1} returned no image data: ${JSON.stringify(data)}`);
      }

      const responseText = await res.text().catch(() => "");
      throw new Error(`Account ${i + 1} returned unsupported response (${contentType}): ${responseText.slice(0, 300)}`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`[Cloudflare] Account ${i + 1} failed, trying next available account:`, lastError.message);
    }
  }

  throw lastError || new Error("All Cloudflare accounts failed to generate image.");
}

async function generateWithReplicate(prompt: string): Promise<ImageResult> {
  const token = Deno.env.get("REPLICATE_API_TOKEN");

  if (!token) {
    throw new Error("REPLICATE_API_TOKEN is not set.");
  }

  const model = Deno.env.get("REPLICATE_IMAGE_MODEL") || "black-forest-labs/flux-schnell";

  const createRes = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "wait",
    },
    body: JSON.stringify({
      input: {
        prompt,
        output_format: "png",
        aspect_ratio: "1:1",
      },
    }),
  });

  const created = await createRes.json().catch(() => ({}));

  if (!createRes.ok) {
    throw new Error(`Replicate image generation failed ${createRes.status}: ${JSON.stringify(created)}`);
  }

  let prediction = created;

  for (let i = 0; i < 18; i++) {
    if (prediction.status === "succeeded") break;

    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(`Replicate prediction ${prediction.status}: ${prediction.error || "unknown error"}`);
    }

    const getUrl = prediction?.urls?.get;
    if (!getUrl) break;

    await new Promise((resolve) => setTimeout(resolve, 1500));

    const pollRes = await fetch(getUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    prediction = await pollRes.json().catch(() => prediction);
  }

  const output = prediction?.output;
  const imageUrl = Array.isArray(output) ? output[0] : typeof output === "string" ? output : "";

  if (!imageUrl) {
    throw new Error("Replicate returned no image URL.");
  }

  return await downloadImageToBase64(imageUrl, "replicate", model);
}

async function generateWithTogether(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("TOGETHER_API_KEY");

  if (!apiKey) {
    throw new Error("TOGETHER_API_KEY is not set.");
  }

  const model = Deno.env.get("TOGETHER_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell-Free";

  const res = await fetch("https://api.together.xyz/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      width: 1024,
      height: 1024,
      steps: 4,
      n: 1,
      response_format: "b64_json",
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(`Together image generation failed ${res.status}: ${JSON.stringify(data)}`);
  }

  const b64 = data?.data?.[0]?.b64_json;

  if (b64) {
    return {
      base64: b64,
      mimeType: "image/png",
      provider: "together",
      model,
    };
  }

  const imageUrl = data?.data?.[0]?.url;

  if (imageUrl) {
    return await downloadImageToBase64(imageUrl, "together", model);
  }

  throw new Error("Together returned no image data.");
}

async function generateWithHuggingFace(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("HUGGINGFACE_API_KEY") || Deno.env.get("HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY");

  if (!apiKey) {
    throw new Error("HUGGINGFACE_API_KEY is not set.");
  }

  const model = Deno.env.get("HUGGINGFACE_IMAGE_MODEL") || "black-forest-labs/FLUX.1-schnell";

  const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "image/png",
    },
    body: JSON.stringify({ inputs: prompt }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HuggingFace image generation failed ${res.status}: ${text}`);
  }

  const mimeType = res.headers.get("content-type") || "image/png";

  if (mimeType.toLowerCase().includes("svg")) {
    throw new Error("HuggingFace returned SVG. Refused.");
  }

  if (mimeType.toLowerCase().includes("json")) {
    const text = await res.text().catch(() => "");
    throw new Error(`HuggingFace returned JSON instead of image: ${text.slice(0, 200)}`);
  }

  const arrayBuffer = await res.arrayBuffer();

  return {
    base64: bytesToBase64(new Uint8Array(arrayBuffer)),
    mimeType,
    provider: "huggingface",
    model,
  };
}

async function generateWithLovable(prompt: string): Promise<ImageResult> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");

  if (!apiKey) {
    throw new Error("LOVABLE_API_KEY is not set.");
  }

  const url = "https://ai.gateway.lovable.dev/v1/images/generations";
  const model = "openai/gpt-image-2.5-sunburst";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, prompt, size: "1024x1024", n: 1 }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(`Lovable image generation failed ${res.status}: ${JSON.stringify(data)}`);
  }

  const extracted = extractImageFromAiRouteResponse(data);

  if (extracted.base64) {
    return {
      base64: extracted.base64,
      mimeType: extracted.mimeType || "image/png",
      provider: "lovable",
      model,
    };
  }

  if (extracted.imageUrl) {
    return await downloadImageToBase64(extracted.imageUrl, "lovable", model);
  }

  throw new Error("Lovable returned no image data.");
}

async function generateAiImage(args: {
  prompt: string;
  priority: string[];
  enabledMap: Map<string, boolean>;
  supabaseUrl: string;
  serviceRoleKey: string;
  authHeader: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  questionText: string;
  labelLetters: string[];
  admin?: any;
}): Promise<ImageResult> {
  // Try configured image providers in priority order; cached diagrams are handled before this call.
  const errors: string[] = [];

  const recordSuccess = (p: string) => {
    if (!args.admin) return;
    args.admin.rpc("record_provider_success", { p_provider: p }).then(
      () => {},
      () => {},
    );
  };

  const recordFailure = (p: string, msg: string) => {
    if (!args.admin) return;

    const m = (msg || "").toLowerCase();

    const rateLimited = m.includes("429") || m.includes("rate");
    const balanceIssue =
      m.includes("402") ||
      m.includes("balance") ||
      m.includes("credit") ||
      m.includes("insufficient") ||
      m.includes("quota");

    args.admin
      .rpc("record_provider_failure", {
        p_provider: p,
        p_error: msg.slice(0, 500),
        p_rate_limited: rateLimited,
        p_balance_issue: balanceIssue,
      })
      .then(
        () => {},
        () => {},
      );
  };

  for (const rawProvider of args.priority) {
    const provider = normalizeProviderName(rawProvider);

    if (!isImageProvider(provider)) continue;

    if (!providerIsEnabled(provider, args.enabledMap)) {
      errors.push(`${provider}: disabled or cooling down`);
      continue;
    }

    try {
      let result: ImageResult | null = null;

      if (provider === "ai_api") {
        result = await generateWithAiApiRoute({
          supabaseUrl: args.supabaseUrl,
          serviceRoleKey: args.serviceRoleKey,
          authHeader: args.authHeader,
          prompt: args.prompt,
          subject: args.subject,
          topic: args.topic,
          subtopic: args.subtopic,
          questionText: args.questionText,
          labelLetters: args.labelLetters,
        });
      } else if (provider === "openai") {
        result = await generateWithOpenAI(args.prompt);
      } else if (provider === "gemini") {
        result = await generateWithGemini(args.prompt);
      } else if (provider === "stability") {
        result = await generateWithStability(args.prompt);
      } else if (provider === "cloudflare") {
        result = await generateWithCloudflare(args.prompt);
      } else if (provider === "replicate") {
        result = await generateWithReplicate(args.prompt);
      } else if (provider === "together") {
        result = await generateWithTogether(args.prompt);
      } else if (provider === "huggingface") {
        result = await generateWithHuggingFace(args.prompt);
      } else if (provider === "lovable") {
        result = await generateWithLovable(args.prompt);
      }

      if (result) {
        if (!result.base64) {
          throw new Error(`${provider} returned no base64 image data.`);
        }

        if (result.mimeType.toLowerCase().includes("svg")) {
          throw new Error(`${provider} returned SVG. Refused.`);
        }

        recordSuccess(provider);

        return result;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);

      console.error(`${provider} image generation failed:`, msg);

      errors.push(`${provider}: ${msg}`);
      recordFailure(provider, msg);
    }
  }

  throw new Error(`All image-capable providers failed. ${errors.join(" | ")}`);
}

async function deleteStaleCachedDiagram(admin: any, promptHash: string) {
  const { error } = await admin.from("diagram_images").delete().eq("prompt_hash", promptHash);

  if (error) {
    console.error("Could not delete stale diagram cache:", error.message);
  }
}

type FigureCandidate = {
  id: string;
  table: "assessment_objects" | "zscribe_questions";
  imageCol: "figure_image_url" | "visual_image_url";
  title: string;
  subject: string;
  topic: string;
  subtopic: string;
  text: string;
  imageUrl: string | null;
  visualPrompt: string | null;
  createdAt: string;
};

type AdminClient = ReturnType<typeof createClient>;
type DiagramCacheRow = { image_url: string; prompt: string | null; provider: string | null };
type BatchResultItem = {
  id: string;
  table: FigureCandidate["table"];
  title: string;
  subject: string;
  subtopic: string;
  status: "success" | "failed";
  prompt: string;
  imageUrl?: string;
  provider?: string;
  model?: string;
  error?: string;
};

const FIGURE_REFERENCE_RE = /\b(fig\.?|figure|diagram|graph|drawing|illustration|photograph)\b/i;

function toFigureCandidate(table: FigureCandidate["table"], row: Record<string, unknown>): FigureCandidate {
  if (table === "assessment_objects") {
    const text = [row.title, row.scenario].map(clean).filter(Boolean).join("\n\n");
    return {
      id: clean(row.id),
      table,
      imageCol: "figure_image_url",
      title: clean(row.title) || clean(row.scenario).slice(0, 100) || "Assessment figure",
      subject: clean(row.subject), topic: clean(row.topic), subtopic: clean(row.subtopic),
      text,
      imageUrl: clean(row.figure_image_url) || null,
      visualPrompt: null,
      createdAt: clean(row.created_at),
    };
  }

  const text = [row.question_stem, row.question_text].map(clean).filter(Boolean).join("\n\n");
  return {
    id: clean(row.id),
    table,
    imageCol: "visual_image_url",
    title: clean(row.question_title) || clean(row.question_stem).slice(0, 100) || "Question figure",
    subject: clean(row.subject), topic: clean(row.topic), subtopic: clean(row.subtopic),
    text,
    imageUrl: clean(row.visual_image_url) || null,
    visualPrompt: clean(row.visual_prompt || row.diagram_prompt) || null,
    createdAt: clean(row.created_at),
  };
}

async function readFigureCandidates(admin: AdminClient, missingOnly = false): Promise<FigureCandidate[]> {
  const sources = [
    {
      table: "assessment_objects" as const,
      select: "id,title,scenario,subject,topic,subtopic,figure_image_url,created_at",
    },
    {
      table: "zscribe_questions" as const,
      select: "id,question_title,question_stem,question_text,subject,topic,subtopic,visual_image_url,visual_prompt,diagram_prompt,created_at",
    },
  ];
  const candidates: FigureCandidate[] = [];

  for (const source of sources) {
    const rows: Record<string, unknown>[] = [];
    const imageCol = source.table === "assessment_objects" ? "figure_image_url" : "visual_image_url";
    for (let offset = 0; ; offset += 500) {
      let query = admin.from(source.table).select(source.select);
      if (missingOnly) query = query.is(imageCol, null);
      const { data, error } = await query.range(offset, offset + 499);
      if (error) throw new Error(`Could not scan ${source.table}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < 500) break;
    }
    for (const row of rows) {
      const candidate = toFigureCandidate(source.table, row);
      if (FIGURE_REFERENCE_RE.test(candidate.text)) candidates.push(candidate);
    }
  }

  return candidates;
}

type DiagramVerdict = { suitable: boolean; reason: string };

// Gemini vision check: does the generated diagram actually match the question?
async function verifyDiagramFit(args: {
  imageBase64: string;
  mimeType: string;
  candidate: FigureCandidate;
  labelLetters: string[];
}): Promise<DiagramVerdict> {
  if (!geminiAvailable()) return { suitable: true, reason: "no verifier configured" };
  try {
    const labelNote = args.labelLetters.length
      ? `The diagram must show ONLY the letter labels ${args.labelLetters.join(", ")} pointing at the correct parts.`
      : "Any labels must be correct and relevant.";
    const { data } = await geminiImageJson<DiagramVerdict>(
      "You are a strict LGCSE exam-paper diagram reviewer. Decide whether a generated diagram is good enough to print in an exam paper for the given question.",
      `Subject: ${args.candidate.subject || "unknown"}\nTopic: ${args.candidate.topic || "unknown"}\n\nQuestion text:\n${args.candidate.text.slice(0, 1500)}\n\n${labelNote}\n\nReject the image if it: shows the wrong subject matter or apparatus, is a generic/decorative picture unrelated to the question, contains people or scenery, has garbled or wrong labels, is a photo/3D render instead of a clean line diagram, or is blank/unreadable. Approve only if a student could genuinely answer the question using this figure.\n\nReply JSON: {"suitable": true|false, "reason": "one short sentence"}`,
      args.imageBase64,
      args.mimeType,
    );
    return { suitable: Boolean(data?.suitable), reason: clean(data?.reason) || "no reason given" };
  } catch (e) {
    console.warn("Diagram verification failed, accepting image:", e instanceof Error ? e.message : e);
    return { suitable: true, reason: "verifier unavailable" };
  }
}

const MAX_FIGURE_ATTEMPTS = 3;

async function createStoredFigure(args: {
  admin: AdminClient;
  user: { id: string };
  authHeader: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  priority: string[];
  enabledMap: Map<string, boolean>;
  candidate: FigureCandidate;
  /** Skip the diagram cache (used when re-reviewing an existing bad figure). */
  skipCache?: boolean;
}) {
  const { candidate, admin } = args;
  const prompt = candidate.visualPrompt || `Draw the figure this exam question refers to, as a clean LGCSE exam-paper diagram:\n${candidate.text.slice(0, 2500)}`;
  const labelLetters = getFinalLabelLetters({ explicitLetters: [], prompt, questionText: candidate.text });
  const finalPrompt = buildExamImagePrompt({
    prompt,
    subject: candidate.subject || null,
    topic: candidate.topic || null,
    subtopic: candidate.subtopic || null,
    visualType: "ai_image",
    questionText: candidate.text.slice(0, 2500),
    labelLetters,
  });
  const hash = await sha256(`${candidate.subject}|${candidate.topic}|${candidate.subtopic}|ai_image|${finalPrompt}`.toLowerCase());
  const { data: cached } = args.skipCache
    ? { data: null }
    : await admin
      .from("diagram_images")
      .select("image_url,provider")
      .eq("prompt_hash", hash)
      .maybeSingle();

  let imageUrl = cached?.image_url && !isBadImageUrl(cached.image_url) ? cached.image_url : "";
  let provider = cached?.provider || "cache";
  let model = "";
  let attempts = 0;
  let verdict: DiagramVerdict | null = null;

  if (!imageUrl) {
    // Generate → verify with Gemini vision → retry with feedback until it fits the question.
    let best: { image: ImageResult; verdict: DiagramVerdict } | null = null;
    let lastRejection = "";

    for (let attempt = 1; attempt <= MAX_FIGURE_ATTEMPTS; attempt++) {
      attempts = attempt;
      const attemptPrompt = lastRejection
        ? `${finalPrompt}\n\nA previous version of this diagram was rejected because: ${lastRejection}. Draw it again and fix exactly that problem.`
        : finalPrompt;

      const image = await generateAiImage({
        prompt: attemptPrompt,
        priority: args.priority,
        enabledMap: args.enabledMap,
        supabaseUrl: args.supabaseUrl,
        serviceRoleKey: args.serviceRoleKey,
        authHeader: args.authHeader,
        subject: candidate.subject || null,
        topic: candidate.topic || null,
        subtopic: candidate.subtopic || null,
        questionText: candidate.text,
        labelLetters,
        admin,
      });

      const check = await verifyDiagramFit({
        imageBase64: image.base64,
        mimeType: image.mimeType,
        candidate,
        labelLetters,
      });

      if (check.suitable) {
        best = { image, verdict: check };
        break;
      }

      console.warn(`Figure attempt ${attempt} rejected for ${candidate.id}: ${check.reason}`);
      lastRejection = check.reason;
      if (!best) best = { image, verdict: check };
    }

    if (!best) throw new Error("Image generation produced no result.");
    verdict = best.verdict;
    imageUrl = await uploadBase64Image({
      supabase: admin,
      base64: best.image.base64,
      mimeType: best.image.mimeType,
      hash: attempts > 1 ? `${hash}-a${attempts}` : hash,
    });
    provider = best.image.provider;
    model = best.image.model;

    const { error: cacheError } = await admin.from("diagram_images").upsert({
      prompt_hash: hash,
      prompt,
      image_url: imageUrl,
      svg_code: "",
      provider,
      title: candidate.title,
      description: prompt,
      visual_type: "ai_image",
      labels: labelLetters,
      subject: candidate.subject || null,
      topic: candidate.topic || null,
      subtopic: candidate.subtopic || null,
      created_by: args.user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "prompt_hash" });
    if (cacheError) throw new Error(`Could not save generated image cache: ${cacheError.message}`);
  }

  const { error: updateError } = await admin.from(candidate.table).update({ [candidate.imageCol]: imageUrl }).eq("id", candidate.id);
  if (updateError) throw new Error(`Image generated but question update failed: ${updateError.message}`);

  return { imageUrl, provider, model, prompt, attempts, verdict };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return json(401, {
        success: false,
        error: "Unauthorized: missing auth header",
      });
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

    const isScheduledServiceCall = authHeader === `Bearer ${serviceRoleKey}`;
    const user = isScheduledServiceCall
      ? { id: SUPER_ADMIN_USER_ID, email: SUPER_ADMIN_EMAIL }
      : await getCurrentUser(admin, authHeader);

    if (!user) {
      return json(401, {
        success: false,
        error: "Unauthorized: invalid user",
      });
    }

    let body = (await req.json().catch(() => ({}))) as RequestBody;
    if (isScheduledServiceCall && !body.batchMissingFigures && !body.reviewExistingFigures) {
      return json(403, { success: false, error: "Service-role calls are restricted to batch figure generation." });
    }
    if ((isScheduledServiceCall || body.autonomous) && !(await canRunAutonomous(admin, "diagrams"))) return json(200, { processed: 0, skipped: "paused" });
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);

    // Figure mode: any signed-in student may fill a missing figure, but the prompt
    // comes from the stored question, never from the client, and is saved once.
    let figureTarget: { table: string; id: string; imageCol: string } | null = null;
    const ft = body.figureFor;
    const paperFigure = body.paperFigure;
    if (paperFigure) {
      if (isScheduledServiceCall || typeof paperFigure.text !== 'string' || paperFigure.text.length < 10 || paperFigure.text.length > 24000 || typeof paperFigure.subject !== 'string' || paperFigure.subject.length > 100) return json(400, { error: 'Please select a valid paper question.' });
      const { data: quota, error: quotaError } = await admin.rpc('consume_ai_quota', { p_user_id: user.id, p_task_type: 'paper-figure' });
      if (quotaError || !quota?.allowed) return json(429, { error: 'AI is unavailable or your daily allowance has been reached.' });
      body = { prompt: `Reconstruct only the technical figure explicitly described by this past-paper question. Do not invent unspecified measurements or labels. Question:\n${paperFigure.text}`.slice(0, 2900), questionText: paperFigure.text.slice(0, 2500), subject: paperFigure.subject, saveToVisuals: false };
    }
    if (ft?.table && ft?.id && FIGURE_TABLES[ft.table]) {
      const cfg = FIGURE_TABLES[ft.table];
      const { data: row } = await admin.from(ft.table).select(cfg.textCols).eq("id", ft.id).maybeSingle();
      if (!row) return json(404, { success: false, error: "Question not found." });
      const existing = row[cfg.imageCol] || row.image_url || row.stem_visual_image_url;
      if (existing && !forceRegenerate) return json(200, { success: true, cached: true, imageUrl: existing });
      if (ft.table === "assessment_objects") {
        const { data: qs } = await admin.from("assessment_questions").select("question_text").eq("assessment_id", ft.id).order("order_index");
        row.question_text = (qs || []).map((q: any) => q.question_text).join("\n");
      }
      const text0 = [row.title, row.scenario, row.question_stem, row.question_text].filter(Boolean).join(" ");
      if (!/\b(fig\.?|figure|diagram|graph|drawing|illustration|photograph)\b/i.test(text0)) {
        return json(400, { success: false, error: "This question doesn't refer to a figure." });
      }
      const text = [row.title, row.scenario, row.question_stem, row.question_text].filter(Boolean).join("\n\n").slice(0, 2500);
      body = {
        prompt: row.visual_prompt || `Draw the figure this exam question refers to, as a clean LGCSE exam-paper diagram:\n${text}`,
        subject: row.subject, topic: row.topic, subtopic: row.subtopic,
        questionText: text, saveToVisuals: false, forceRegenerate,
      };
      figureTarget = { table: ft.table, id: ft.id, imageCol: cfg.imageCol };
    }

    const requiredPermissions = body.monitorFigures
      ? ["visuals_studio.view"]
      : ["visuals_studio.generate", "visuals_studio.edit"];
    const permission = paperFigure || (figureTarget && !forceRegenerate)
      ? { allowed: true, email: "", profileRole: null }
      : await isVisualEditor(admin, user, requiredPermissions);

    if (!permission.allowed) {
      return json(403, {
        success: false,
        error: "Forbidden: admin or visuals editor access required",
        email: permission.email,
        profile_role: permission.profileRole,
      });
    }

    if (body.monitorFigures) {
      const candidates = (await readFigureCandidates(admin)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const generatedRows = candidates.filter((item) => item.imageUrl && !isBadImageUrl(item.imageUrl));
      const pendingRows = candidates.filter((item) => !item.imageUrl).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const generatedSample = generatedRows.slice(0, 100);
      const pendingSample = pendingRows.slice(0, 100);
      const urls = generatedSample.map((item) => item.imageUrl).filter(Boolean);
      const { data: cacheRows } = urls.length
        ? await admin.from("diagram_images").select("image_url,prompt,provider").in("image_url", urls)
        : { data: [] };
      const cacheByUrl = new Map((cacheRows || []).map((row: any) => [row.image_url, row]));
      const viewItem = (item: FigureCandidate) => {
        const cache = item.imageUrl ? cacheByUrl.get(item.imageUrl) : null;
        return {
          id: item.id,
          table: item.table,
          title: item.title,
          subject: item.subject,
          topic: item.topic,
          subtopic: item.subtopic,
          prompt: cache?.prompt || item.visualPrompt || item.text,
          provider: cache?.provider || "unknown",
          imageUrl: item.imageUrl,
          createdAt: item.createdAt,
        };
      };

      return json(200, {
        metrics: {
          needingFigures: candidates.length,
          generated: generatedRows.length,
          pending: pendingRows.length,
          generating: 0,
        },
        generated: generatedSample.map(viewItem),
        pending: pendingSample.map(viewItem),
      });
    }

    if (body.reviewExistingFigures) {
      const batchLimit = Math.max(1, Math.min(5, Math.floor(Number(body.limit) || 3)));
      const existing = (await readFigureCandidates(admin))
        .filter((item) => item.imageUrl && !isBadImageUrl(item.imageUrl));
      // Rotate through the catalogue hourly so every figure gets reviewed over time,
      // instead of re-checking the same oldest few on every tick.
      const hourSeed = Math.floor(Date.now() / 3_600_000);
      const spin = (s: string) => {
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return h;
      };
      const withImages = existing
        .map((item) => ({ item, k: spin(`${item.id}:${hourSeed}`) }))
        .sort((a, b) => a.k - b.k)
        .slice(0, batchLimit)
        .map((x) => x.item);
      const priority = [...AUTO_IMAGE_PROVIDERS];
      const enabledMap = await getEnabledProviderMap(admin);
      const items: any[] = [];

      for (const candidate of withImages) {
        try {
          const res = await fetch(candidate.imageUrl!);
          if (!res.ok) throw new Error(`Could not download existing figure: ${res.status}`);
          const mimeType = res.headers.get("content-type") || "image/jpeg";
          const base64 = bytesToBase64(new Uint8Array(await res.arrayBuffer()));
          const labelLetters = getFinalLabelLetters({ explicitLetters: [], prompt: candidate.visualPrompt || "", questionText: candidate.text });
          const verdict = await verifyDiagramFit({ imageBase64: base64, mimeType, candidate, labelLetters });

          if (verdict.suitable) {
            items.push({ id: candidate.id, table: candidate.table, title: candidate.title, subject: candidate.subject, status: "kept", reason: verdict.reason });
            continue;
          }

          const result = await createStoredFigure({ admin, user, authHeader, supabaseUrl, serviceRoleKey, priority, enabledMap, candidate, skipCache: true });
          items.push({
            id: candidate.id, table: candidate.table, title: candidate.title, subject: candidate.subject,
            status: "regenerated", rejectedBecause: verdict.reason, imageUrl: result.imageUrl,
            provider: result.provider, attempts: result.attempts,
          });
        } catch (error) {
          items.push({ id: candidate.id, table: candidate.table, title: candidate.title, status: "failed", error: error instanceof Error ? error.message : String(error) });
        }
      }

      return json(200, {
        reviewed: items.length,
        kept: items.filter((i) => i.status === "kept").length,
        regenerated: items.filter((i) => i.status === "regenerated").length,
        failed: items.filter((i) => i.status === "failed").length,
        items,
      });
    }

    if (body.batchMissingFigures) {
      const batchLimit = Math.max(1, Math.min(10, Math.floor(Number(body.limit) || 10)));
      const excludedIds = new Set((body.excludeIds || []).map(clean));
      const candidates = (await readFigureCandidates(admin, true))
        .filter((item) => !item.imageUrl)
        .filter((item) => !excludedIds.has(item.id) && !excludedIds.has(`${item.table}:${item.id}`))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(0, batchLimit);
      // Autonomous figure batches always try Cloudflare Workers AI first, then Lovable AI.
      const priority = [...AUTO_IMAGE_PROVIDERS];
      const enabledMap = await getEnabledProviderMap(admin);
      const items: any[] = [];

      for (const candidate of candidates) {
        try {
          const result = await createStoredFigure({
            admin, user, authHeader, supabaseUrl, serviceRoleKey, priority, enabledMap, candidate,
          });
          items.push({
            id: candidate.id, table: candidate.table, title: candidate.title, subject: candidate.subject,
            subtopic: candidate.subtopic, status: "success", imageUrl: result.imageUrl, provider: result.provider,
            prompt: result.prompt, model: result.model,
          });
        } catch (error) {
          items.push({
            id: candidate.id, table: candidate.table, title: candidate.title, subject: candidate.subject,
            subtopic: candidate.subtopic, status: "failed", prompt: candidate.visualPrompt || candidate.text,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return json(200, {
        processed: items.length,
        success: items.filter((item) => item.status === "success").length,
        failed: items.filter((item) => item.status === "failed").length,
        items,
      });
    }

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const visualType = clean(body.visualType || body.visual_type || "ai_image") || "ai_image";
    const questionText = clean(body.questionText || body.question_text);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) {
      return json(400, {
        success: false,
        error: "Missing or invalid prompt.",
      });
    }

    if (prompt.length > 3000) {
      return json(400, {
        success: false,
        error: "Prompt too long. Keep it below 3000 characters.",
      });
    }

    const labelLetters = getFinalLabelLetters({
      explicitLetters: body.labelLetters || body.visual_labels,
      prompt,
      questionText,
    });

    const finalPrompt = buildExamImagePrompt({
      prompt,
      subject,
      topic,
      subtopic,
      visualType,
      questionText,
      labelLetters,
    });

    const hash = await sha256(
      `${subject || ""}|${topic || ""}|${subtopic || ""}|ai_image|${finalPrompt}`.toLowerCase(),
    );

    if (!forceRegenerate) {
      const { data: cached } = await admin
        .from("diagram_images")
        .select("image_url, provider, title, description, visual_type, labels, svg_code")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (
        cached?.image_url &&
        cached?.visual_type === "ai_image" &&
        !cached?.svg_code &&
        !isBadImageUrl(cached.image_url)
      ) {
        if (figureTarget) {
          await admin.from(figureTarget.table).update({ [figureTarget.imageCol]: cached.image_url }).eq("id", figureTarget.id);
        }
        return json(200, {
          success: true,
          cached: true,
          imageUrl: cached.image_url,
          svgCode: "",
          provider: cached.provider || "cache",
          visualType: "ai_image",
          title: cached.title || subtopic || topic || "AI diagram",
          description: cached.description || prompt,
          labels: cached.labels || labelLetters,
          imageOnly: true,
          aiOnly: true,
        });
      }

      if (cached) {
        await deleteStaleCachedDiagram(admin, hash);
      }
    }

    const priority = await getProviderPriority(admin);
    const enabledMap = await getEnabledProviderMap(admin);

    const aiImage = await generateAiImage({
      prompt: finalPrompt,
      priority,
      enabledMap,
      supabaseUrl,
      serviceRoleKey,
      authHeader,
      subject,
      topic,
      subtopic,
      questionText,
      labelLetters,
      admin,
    });

    if (!aiImage.base64 || aiImage.mimeType.toLowerCase().includes("svg")) {
      throw new Error("AI provider returned invalid image data or SVG. Refused.");
    }

    const imageUrl = await uploadBase64Image({
      supabase: admin,
      base64: aiImage.base64,
      mimeType: aiImage.mimeType,
      hash: forceRegenerate ? `${hash}-${Date.now()}` : hash,
    });

    if (isBadImageUrl(imageUrl)) {
      throw new Error("Generated image URL failed validation.");
    }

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
        labels: labelLetters,
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "prompt_hash" },
    );

    if (figureTarget) {
      await admin.from(figureTarget.table).update({ [figureTarget.imageCol]: imageUrl }).eq("id", figureTarget.id);
    }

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
          labels: labelLetters,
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
      providerPriorityTried: priority,
      visualType: "ai_image",
      title,
      description,
      labels: labelLetters,
      imageOnly: true,
      aiOnly: true,
    });
  } catch (e) {
    console.error("generate-diagram error:", e);

    return json(500, {
      success: false,
      error: e instanceof Error ? e.message : "Unknown error",
      fallback: false,
      svgCode: "",
      imageOnly: true,
      aiOnly: true,
      message: "AI image generation failed. No SVG/template fallback was used.",
    });
  }
});
