/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type ImageResult = {
  imageUrl: string;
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

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 3) {
      return jsonResponse({ error: "Missing or invalid prompt" }, 400);
    }

    if (prompt.length > 2500) {
      return jsonResponse({ error: "Prompt is too long. Keep it below 2500 characters." }, 400);
    }

    const normalizedPrompt = prompt.trim().toLowerCase();
    const hash = await sha256(normalizedPrompt);

    if (!forceRegenerate) {
      const { data: cached, error: cacheError } = await supabase
        .from("diagram_images")
        .select("image_url, provider")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cacheError) {
        console.error("Cache check error:", cacheError.message);
      }

      if (cached?.image_url) {
        return jsonResponse({
          imageUrl: cached.image_url,
          cached: true,
          provider: cached.provider || "cache",
        });
      }
    }

    const fullPrompt = buildEducationalDiagramPrompt(prompt, subject, topic, subtopic);

    const { imageUrl, provider } = await generateImageWithFallback({
      prompt: fullPrompt,
      promptHash: hash,
      supabase,
      userId: user.id,
    });

    await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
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

    return jsonResponse({
      imageUrl,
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

function buildEducationalDiagramPrompt(
  prompt: string,
  subject?: string | null,
  topic?: string | null,
  subtopic?: string | null,
) {
  return `
Create an educational diagram for Z-Scribe.

Purpose:
This image will be used in a study app for LGCSE students.

Subject: ${subject || "Not specified"}
Topic: ${topic || "Not specified"}
Subtopic: ${subtopic || "Not specified"}

Diagram request:
${prompt}

Style requirements:
- Educational textbook-style diagram
- Clean flat illustration
- White or very light background
- High contrast
- Clear labels
- Simple arrows where useful
- Scientifically accurate
- No clutter
- No watermarks
- No realistic photography
- No scary or graphic imagery
- No unnecessary decoration
- Make it easy for a student to understand quickly

Label requirements:
- Use short readable labels
- Keep label text large enough
- Prefer simple school-level wording
- Make the diagram useful for revision

Output:
Generate the final diagram image.
`;
}

async function generateImageWithFallback(args: {
  prompt: string;
  promptHash: string;
  supabase: ReturnType<typeof createClient>;
  userId: string;
}): Promise<ImageResult> {
  const providers = [
    {
      name: "gemini",
      enabled: Boolean(Deno.env.get("GEMINI_API_KEY")),
      call: () =>
        generateWithGeminiImage({
          prompt: args.prompt,
          promptHash: args.promptHash,
          supabase: args.supabase,
        }),
    },
    {
      name: "lovable",
      enabled: Boolean(Deno.env.get("LOVABLE_API_KEY")),
      call: () => generateWithLovableImage(args.prompt),
    },
  ];

  const errors: string[] = [];

  for (const provider of providers) {
    if (!provider.enabled) {
      errors.push(`${provider.name}: missing API key`);
      continue;
    }

    try {
      const result = await provider.call();

      if (result?.imageUrl) {
        return {
          imageUrl: result.imageUrl,
          provider: provider.name,
        };
      }

      errors.push(`${provider.name}: no image returned`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown provider error";

      console.error(`${provider.name} failed:`, message);
      errors.push(`${provider.name}: ${message}`);

      continue;
    }
  }

  throw new Error(`All image providers failed: ${errors.join(" | ")}`);
}

async function generateWithGeminiImage(args: {
  prompt: string;
  promptHash: string;
  supabase: ReturnType<typeof createClient>;
}): Promise<{ imageUrl: string }> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: args.prompt,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
        },
      }),
    },
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini image failed ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  const parts = data?.candidates?.[0]?.content?.parts || [];

  let imageBase64 = "";
  let mimeType = "image/png";

  for (const part of parts) {
    if (part?.inlineData?.data) {
      imageBase64 = part.inlineData.data;
      mimeType = part.inlineData.mimeType || "image/png";
      break;
    }

    if (part?.inline_data?.data) {
      imageBase64 = part.inline_data.data;
      mimeType = part.inline_data.mime_type || "image/png";
      break;
    }
  }

  if (!imageBase64) {
    throw new Error("Gemini returned no inline image data");
  }

  const imageBytes = base64ToUint8Array(imageBase64);

  const extension =
    mimeType.includes("jpeg") || mimeType.includes("jpg") ? "jpg" : mimeType.includes("webp") ? "webp" : "png";

  const filePath = `generated/${args.promptHash}.${extension}`;

  await ensureBucketExists(args.supabase, "diagram-images");

  const { error: uploadError } = await args.supabase.storage.from("diagram-images").upload(filePath, imageBytes, {
    contentType: mimeType,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Supabase image upload failed: ${uploadError.message}`);
  }

  const { data: publicData } = args.supabase.storage.from("diagram-images").getPublicUrl(filePath);

  if (!publicData?.publicUrl) {
    throw new Error("Could not get public URL for uploaded diagram");
  }

  return {
    imageUrl: publicData.publicUrl,
  };
}

async function generateWithLovableImage(prompt: string): Promise<{ imageUrl: string }> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");

  if (!apiKey) {
    throw new Error("LOVABLE_API_KEY missing");
  }

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      modalities: ["image", "text"],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Lovable image failed ${response.status}: ${errorText}`);
  }

  const data = await response.json();

  const imageUrl: string | undefined = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;

  if (!imageUrl) {
    throw new Error("Lovable returned no image URL");
  }

  return {
    imageUrl,
  };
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
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

function base64ToUint8Array(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}
