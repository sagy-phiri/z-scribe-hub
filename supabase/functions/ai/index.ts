/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { AiError, clampTemperature, sanitizeMessages } from "../_shared/ai/provider.ts";
import {
  callWithFallback,
  getConfiguredTextProviderNames,
  getProviderTestTargets,
  testConfiguredTextProviderKeys,
} from "../_shared/ai-providers.ts";
import { chatEndpoint, getOllamaRuntimeConfig, ollamaApiKeySet, ollamaHealth } from "../_shared/ollama.ts";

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

    if (action === "test-providers" || action === "provider-catalog") {
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!serviceKey) {
        return json({ success: false, error: { code: "AI_CONFIGURATION_ERROR", message: "Provider diagnostics are unavailable." } }, 500);
      }
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);
      const [{ data: isAdmin }, { data: canManageAi }] = await Promise.all([
        admin.rpc("is_super_admin", { _user_id: user.id }),
        admin.rpc("has_permission", { _user_id: user.id, _permission: "ai" }),
      ]);
      if (!isAdmin && !canManageAi) {
        return json({ success: false, error: { code: "AI_FORBIDDEN", message: "Only AI administrators can test provider keys." } }, 403);
      }

      if (action === "provider-catalog") return json({ success: true, data: { targets: getProviderTestTargets() } });
      const prompt = typeof (body as any).prompt === "string" ? (body as any).prompt.trim() : "hi";
      if (!prompt || prompt.length > 120) {
        return json({ success: false, error: { code: "AI_BAD_REQUEST", message: "Enter a test prompt of 1-120 characters." } }, 400);
      }
      const selection = body.provider || body.secretName ? { provider: body.provider, secretName: body.secretName } : undefined;
      if (selection && (!getProviderTestTargets().some(target => target.provider === selection.provider && target.secretName === selection.secretName))) {
        return json({ success: false, error: { message: "Unknown provider test target." } }, 400);
      }
      const results = await testConfiguredTextProviderKeys(prompt, selection);
      return json({ success: true, data: { prompt, results } });
    }

    if (action === "health") {
      const configuredProviders = getConfiguredTextProviderNames().filter((name) => name !== "ollama");
      try {
        const health = await ollamaHealth();
        return json({ success: true, data: { ...health, configuredProviders } });
      } catch (error) {
        return json({
          success: true,
          data: {
            provider: "ollama",
            ok: false,
            model: "unknown",
            configuredProviders,
            message: error instanceof Error ? error.message : "Could not load the saved AI provider settings.",
          },
        });
      }
    }

    // Test the same shared provider chain used by application features.
    if (action === "test") {
      const promptText = String((body as any).prompt ?? "Reply with: Z-Scribe AI connection OK.");
      const keySet = ollamaApiKeySet();
      const started = Date.now();
      try {
        const out = await callWithFallback([{ role: "user", content: promptText }], {
          maxTokens: 200,
          signal: req.signal,
          functionName: "ai-settings-test",
        });
        const ollamaConfig = out.provider === "ollama" ? await getOllamaRuntimeConfig() : null;
        return json({
          success: true,
          data: {
            provider: out.provider,
            model: out.model,
            baseUrl: ollamaConfig?.baseUrl,
            endpoint: ollamaConfig ? `${ollamaConfig.baseUrl}/api/chat` : "Configured provider endpoint",
            apiKeySet: keySet,
            authHeaderSent: out.provider === "ollama"
              ? keySet ? "Bearer •••" : "none"
              : "Provider-specific authentication",
            headerSource: out.provider === "ollama" ? (keySet ? "Ollama server secret" : "none") : "Edge Function secret",
            httpStatus: 200,
            latencyMs: Date.now() - started,
            promptTokens: null,
            completionTokens: null,
            totalTokens: null,
            output: out.text,
          },
        });
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        const statusMatch = detail.match(/\b(\d{3})\b/);
        let runtimeConfig: Awaited<ReturnType<typeof getOllamaRuntimeConfig>> | null = null;
        try {
          runtimeConfig = await getOllamaRuntimeConfig();
        } catch {
          // Keep the provider failure as the primary diagnostic.
        }
        return json({
          success: false,
          error: {
            code: "AI_PROVIDER_UNAVAILABLE",
            message: "All configured AI providers failed. Check the Ollama server and provider secrets.",
            detail,
          },
          data: {
            baseUrl: runtimeConfig?.baseUrl,
            endpoint: runtimeConfig ? `${runtimeConfig.baseUrl}/api/chat` : chatEndpoint(),
            model: runtimeConfig?.model ?? "unknown",
            apiKeySet: keySet,
            authHeaderSent: keySet ? "Bearer •••" : "none",
            headerSource: keySet ? "Ollama server secret" : "none",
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
    const result = await callWithFallback(messages, {
      model: typeof (body as any).model === "string" ? (body as any).model : undefined,
      temperature: Number.isFinite((body as any).temperature) ? clampTemperature((body as any).temperature) : undefined,
      maxTokens: Number.isFinite((body as any).maxTokens) ? Number((body as any).maxTokens) : undefined,
      signal: req.signal,
      functionName: "ai-chat-api",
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
