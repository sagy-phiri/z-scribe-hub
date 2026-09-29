// Scanner: Lovable AI reads the photo first; OCR.space is a backup.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function lovableRead(imageDataUrl: string, apiKey: string): Promise<string> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch", "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      stream: true,
      store: false,
      reasoning: { effort: "low" },
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: "Transcribe the exam/homework question in this photo exactly, including all parts, numbers, units and formulas. Output only the question text. If there is no readable question, output NONE." },
          { type: "input_image", image_url: imageDataUrl },
        ],
      }],
    }),
  });
  if (!res.ok || !res.body) {
    const err = new Error(`lovable ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(line.slice(5).trim());
        if (ev.type === "response.output_text.delta") text += ev.delta ?? "";
      } catch { /* ignore keep-alives */ }
    }
  }
  text = text.trim();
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

    // 1) Lovable AI vision
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    if (lovableKey) {
      try {
        const text = await lovableRead(image, lovableKey);
        return json(200, { source: "lovable", text, needs_review: true });
      } catch (e) {
        const status = (e as any)?.status;
        console.error("Lovable vision failed:", e);
        if (status === 402 || status === 403) {
          // Credits or workspace limit — try OCR backup, then tell the student.
        }
      }
    }

    // 2) OCR.space backup
    const ocrKey = Deno.env.get("OCR_SPACE_API_KEY");
    if (ocrKey) {
      try {
        const text = await ocrSpace(image, ocrKey);
        return json(200, { source: "ocr", text, needs_review: true });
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
