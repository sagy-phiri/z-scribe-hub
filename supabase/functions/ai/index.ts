/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { AiError, clampTemperature, sanitizeMessages } from "../_shared/ai/provider.ts";
import { getConfiguredProviderId, getProvider } from "../_shared/ai/registry.ts";
import { ollamaBaseUrl, ollamaChat, ollamaHealth, ollamaModel } from "../_shared/ollama.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(e: unknown, status = 500) {
  if (e instanceof AiError) {
    // Internal detail is logged only, never returned.
    if (e.detail) console.error(`[ai] ${e.code}: ${e.detail}`);
    else console.error(`[ai] ${e.code}`);
    return json({ success: false, error: { code: e.code, message: e.message } }, e.status);
  }
  console.error("[ai] unexpected error:", e instanceof Error ? e.message : String(e));
  return json(
    { success: false, error: { code: "AI_PROVIDER_ERROR", message: "The AI service failed to complete your request." } },
    status,
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // ---- Auth: respect Supabase authentication (no open proxy) ----
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ success: false, error: { code: "AI_UNAUTHORIZED", message: "Please sign in to use AI." } }, 401);
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return json({ success: false, error: { code: "AI_UNAUTHORIZED", message: "Please sign in to use AI." } }, 401);
    }

    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
    const action = String((body as any).action ?? "chat");

    // Provider is chosen by server config only — clients cannot pass URLs.
    const providerId = getConfiguredProviderId();
    const provider = getProvider(providerId);

    if (action === "health") {
      const health = await ollamaHealth();
      return json({ success: true, data: health });
    }

    // Admin connection test: returns latency + token metrics, never the API key.
    if (action === "test") {
      const promptText = String((body as any).prompt ?? "Reply with: Z-Scribe AI connection OK.");
      const keySet = !!Deno.env.get("OLLAMA_API_KEY");
      try {
        const out = await ollamaChat([{ role: "user", content: promptText }], { maxTokens: 200 });
        return json({
          success: true,
          data: {
            provider: "ollama",
            model: out.model,
            baseUrl: ollamaBaseUrl(),
            endpoint: `${ollamaBaseUrl()}/v1/chat/completions`,
            apiKeySet: keySet,
            authHeaderSent: keySet ? "Bearer •••" : "none",
            headerSource: keySet ? "OLLAMA_API_KEY" : "none",
            httpStatus: 200,
            latencyMs: out.latencyMs,
            promptTokens: out.promptTokens ?? null,
            completionTokens: out.completionTokens ?? null,
            totalTokens: (out.promptTokens ?? 0) + (out.completionTokens ?? 0) || null,
            output: out.text,
          },
        });
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        const statusMatch = detail.match(/\b(\d{3})\b/);
        return json({
          success: false,
          error: {
            code: "AI_PROVIDER_UNAVAILABLE",
            message: "Could not reach the Ollama endpoint. Check that the server or tunnel is running.",
            detail,
          },
          data: {
            baseUrl: ollamaBaseUrl(),
            endpoint: `${ollamaBaseUrl()}/v1/chat/completions`,
            model: ollamaModel(),
            apiKeySet: keySet,
            authHeaderSent: keySet ? "Bearer •••" : "none",
            headerSource: keySet ? "OLLAMA_API_KEY" : "none",
            httpStatus: statusMatch ? Number(statusMatch[1]) : null,
          },
        }, 200);
      }
    }

    if (action !== "chat" && action !== "generate") {
      return json({ success: false, error: { code: "AI_BAD_REQUEST", message: "Unsupported action." } }, 400);
    }

    const messages = action === "generate"
      ? sanitizeMessages([{ role: "user", content: String((body as any).prompt ?? "") }])
      : sanitizeMessages((body as any).messages);

    const started = Date.now();
    const result = await provider.chat(messages, {
      model: typeof (body as any).model === "string" ? (body as any).model : undefined,
      temperature: clampTemperature((body as any).temperature),
      maxTokens: Number.isFinite((body as any).maxTokens) ? Number((body as any).maxTokens) : undefined,
    });

    // Safe logging: no prompts, no tokens, no user content.
    console.log(
      `[ai] ok provider=${result.provider} model=${result.model} ms=${Date.now() - started} chars=${result.text.length}`,
    );

    return json({
      success: true,
      data: {
        message: { role: "assistant", content: result.text },
        content: result.text,
        provider: result.provider,
        model: result.model,
      },
    });
  } catch (e) {
    return fail(e);
  }
});
