// OCR-first scanner: OCR.space extracts text, returns it to client for editing.
// Vision fallback only if OCR fails AND ai_settings.vision_ai_enabled.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function ocrSpace(imageDataUrl: string, apiKey: string): Promise<string> {
  const form = new FormData();
  form.append("base64Image", imageDataUrl);
  form.append("language", "eng");
  form.append("OCREngine", "2");
  form.append("isOverlayRequired", "false");
  const res = await fetch("https://api.ocr.space/parse/image", {
    method: "POST", headers: { apikey: apiKey }, body: form,
  });
  if (!res.ok) throw new Error(`ocr.space ${res.status}`);
  const data = await res.json();
  if (data.IsErroredOnProcessing) throw new Error(data.ErrorMessage?.join("; ") || "OCR error");
  const text = data.ParsedResults?.map((r: any) => r.ParsedText).join("\n").trim();
  if (!text) throw new Error("empty OCR result");
  return text;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Unauthorized" });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user } } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return json(401, { error: "Unauthorized" });

    const { image } = await req.json();
    if (typeof image !== "string" || image.length > 8_000_000) return json(400, { error: "Invalid image" });

    const { data: settings } = await admin.from("ai_settings").select("scanner_enabled, vision_ai_enabled").eq("id", 1).maybeSingle();
    if (settings?.scanner_enabled === false) {
      return json(200, { fallback: true, message: "Scanner is currently disabled. You can type your question instead." });
    }

    // 1) OCR.space first
    const ocrKey = Deno.env.get("OCR_SPACE_API_KEY");
    if (ocrKey) {
      try {
        const text = await ocrSpace(image, ocrKey);
        return json(200, { source: "ocr", text, needs_review: true });
      } catch (e) {
        console.error("OCR failed:", e);
      }
    }

    // 2) Vision fallback (only if enabled)
    if (!settings?.vision_ai_enabled) {
      return json(200, { fallback: true, message: "Could not read the image. Please type your question." });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json(200, { fallback: true, message: "Could not read the image." });
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "Extract the question text from this image. Reply with just the question, nothing else." },
          { role: "user", content: [{ type: "text", text: "Extract the question text." }, { type: "image_url", image_url: { url: image } }] },
        ],
      }),
    });
    if (!res.ok) return json(200, { fallback: true, message: "Could not read the image." });
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content ?? "";
    return json(200, { source: "vision", text, needs_review: true });
  } catch (e) {
    console.error(e);
    return json(200, { fallback: true, message: "Could not process the image." });
  }
});
