// Gemini backup provider: rotates through all configured keys on 429/quota/auth errors.
import { parseJson } from "./json.ts";

const KEY_NAMES = [
  "Gemini_1", "Gemini_2", "Gemini_3",
  "GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3",
  "GOOGLE_API_KEY",
  "Gemini_API_KEY", "Gemini_API_KEY_2", "Gemini_API_KEY_3",
  "Germini_1", "Germini_2", "Germini_3",
  "Gemini_API_Key", "Gemini_API_Key_2", "Gemini_API_Key_3",
  "Gemini_API_KEY", "Gemini_API_KEY_2", "Gemini_API_KEY_3",
  "GERMINI_API_KEY", "GERMINI_API_KEY_2", "GERMINI_API_KEY_3",
  "Germini_API_KEY", "Germini_API_KEY_2", "Germini_API_KEY_3",
];
export const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
];

export function geminiKeys(): string[] {
  const out: string[] = [];
  for (const n of KEY_NAMES) {
    const v = Deno.env.get(n)?.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}
export const geminiAvailable = () => geminiKeys().length > 0;

export async function geminiJson<T = any>(
  system: string,
  user: string,
  options: { maxOutputTokens?: number; timeoutMs?: number; maxAttempts?: number; maxKeysPerModel?: number } = {},
): Promise<{ data: T; model: string }> {
  const keys = geminiKeys();
  if (!keys.length) throw new Error("No Gemini API key configured");
  const maxAttempts = options.maxAttempts ?? GEMINI_MODELS.length * keys.length;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const maxKeysPerModel = Math.min(keys.length, Math.max(1, Math.floor(options.maxKeysPerModel ?? keys.length)));
  let attempts = 0;
  let billingRequired = false;
  let lastErr = "";
  modelLoop: for (const model of GEMINI_MODELS) {
    for (let i = 0; i < maxKeysPerModel; i++) {
      if (attempts >= maxAttempts) break modelLoop;
      attempts++;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(keys[i])}`,
          {
            method: "POST",
            signal: ctrl.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `${system}\n\nReply with VALID JSON ONLY.` }] },
              contents: [{ role: "user", parts: [{ text: user }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.6,
                ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
              },
            }),
          },
        );
        const raw = await res.text();
        if (!res.ok) {
          lastErr = `Gemini ${model} key#${i + 1}: ${res.status} ${raw.slice(0, 160)}`;
          console.warn(lastErr);
          if (res.status === 403 && /free tier is not available for this project|set up billing to upgrade/i.test(raw)) {
            billingRequired = true;
          }
          if (res.status === 404) break; // model unavailable → next model
          continue; // 429/403/401/5xx → next key
        }
        const body = JSON.parse(raw);
        const text = body?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
        const data = parseJson<T>(text);
        if (data === null) { lastErr = `Gemini ${model}: invalid JSON`; continue; }
        return { data, model };
      } catch (e) {
        lastErr = `Gemini ${model} key#${i + 1}: ${(e as Error).message}`;
      } finally {
        clearTimeout(t);
      }
    }
  }
  if (billingRequired) throw new Error("GEMINI_BILLING_REQUIRED");
  throw new Error(`All Gemini keys failed — ${lastErr}`);
}

// Multimodal check: send an image (base64) plus text, get a JSON verdict back.
export async function geminiImageJson<T = any>(
  system: string,
  userText: string,
  imageBase64: string,
  imageMimeType = "image/jpeg",
): Promise<{ data: T; model: string }> {
  const keys = geminiKeys();
  if (!keys.length) throw new Error("No Gemini API key configured");
  let lastErr = "";
  for (const model of GEMINI_MODELS) {
    for (let i = 0; i < keys.length; i++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 90_000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(keys[i])}`,
          {
            method: "POST",
            signal: ctrl.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `${system}\n\nReply with VALID JSON ONLY.` }] },
              contents: [{
                role: "user",
                parts: [
                  { text: userText },
                  { inline_data: { mime_type: imageMimeType, data: imageBase64 } },
                ],
              }],
              generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
            }),
          },
        );
        const raw = await res.text();
        if (!res.ok) {
          lastErr = `Gemini ${model} key#${i + 1}: ${res.status} ${raw.slice(0, 160)}`;
          console.warn(lastErr);
          if (res.status === 404) break;
          continue;
        }
        const body = JSON.parse(raw);
        const text = body?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
        const data = parseJson<T>(text);
        if (data === null) { lastErr = `Gemini ${model}: invalid JSON`; continue; }
        return { data, model };
      } catch (e) {
        lastErr = `Gemini ${model} key#${i + 1}: ${(e as Error).message}`;
      } finally {
        clearTimeout(t);
      }
    }
  }
  throw new Error(`All Gemini keys failed — ${lastErr}`);
}
