// Scanner: Ollama vision reads the photo first; OCR.space is a backup.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, callJsonWithFallback } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function ollamaRead(imageDataUrl: string, signal?: AbortSignal): Promise<string> {
  const image = /^data:image\/(?:jpe?g|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(imageDataUrl);
  if (!image) throw new Error("The uploaded image must be a valid JPEG, PNG, or WebP data URL.");
  const result = await callWithFallback([{
    role: "user",
    content: "Transcribe the exam/homework question in this photo exactly, including all parts, numbers, units and formulas. Output only the question text. If there is no readable question, output NONE.",
    images: [image[1]],
  }], { signal, temperature: 0.2, functionName: "scan-question-vision" });
  const text = result.text.trim();
  if (!text || text === "NONE") throw new Error("empty vision result");
  return text;
}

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

    const { data: settings } = await admin.from("ai_settings").select("scanner_enabled").eq("id", 1).maybeSingle();
    if (settings?.scanner_enabled === false) {
      return json(200, { fallback: true, message: "Scanner is currently disabled. You can type your question instead." });
    }

    // 1) Ollama vision
    try {
      const text = await ollamaRead(image, req.signal);
      const solution = await callJsonWithFallback<{ explanation: string; solution: string }>(
        "You are an LGCSE tutor. Explain the approach and provide a worked solution. Return JSON with explanation and solution strings.", text,
        { signal: req.signal, functionName: "scan-question-solution" },
      );
      return json(200, { source: "ai", text, question: text, explanation: solution.explanation, solution: solution.solution, needs_review: true });
    } catch (e) {
      console.error("Ollama vision failed:", e instanceof Error ? e.message : String(e));
    }

    // 2) OCR.space backup
    const ocrKey = Deno.env.get("OCR_SPACE_API_KEY");
    if (ocrKey) {
      try {
        const text = await ocrSpace(image, ocrKey);
        const solution = await callJsonWithFallback<{ explanation: string; solution: string }>(
          "You are an LGCSE tutor. Explain the approach and provide a worked solution. Return JSON with explanation and solution strings.", text,
          { signal: req.signal, functionName: "scan-question-solution" },
        );
        return json(200, { source: "ocr", text, question: text, explanation: solution.explanation, solution: solution.solution, needs_review: true });
      } catch (e) {
        console.error("OCR failed:", e);
      }
    }

    return json(200, { fallback: true, message: "Could not read the image. Please type your question." });
  } catch (e) {
    console.error(e);
    return json(200, { fallback: true, message: "Could not process the image." });
  }
});
