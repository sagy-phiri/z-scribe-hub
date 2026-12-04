import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/integrations/supabase/client";

export type ProviderHealthResult = {
  provider: string; secretName: string; model?: string; status: "success" | "error" | "missing";
  latencyMs: number; httpStatus?: number; output?: string; error?: string; checkedAt?: string;
};
type Target = { provider: string; secretName: string };

export async function runProviderDiagnostics(prompt: string, options: {
  signal?: AbortSignal;
  onProgress?: (results: ProviderHealthResult[], total: number) => void;
} = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in again to test your AI providers.");
  const request = async (body: object) => {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/ai`, {
      method: "POST", signal: options.signal,
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success) throw new Error(payload.error?.message || `Provider check failed (HTTP ${response.status}).`);
    return payload.data;
  };
  const { targets } = await request({ action: "provider-catalog" }) as { targets: Target[] };
  const results: ProviderHealthResult[] = [];
  options.onProgress?.(results, targets.length);
  // Isolate every key: one unavailable provider cannot erase the other results.
  for (const target of targets) {
    if (options.signal?.aborted) throw new DOMException("Stopped", "AbortError");
    try {
      const data = await request({ action: "test-providers", prompt, ...target });
      results.push(...data.results);
    } catch (error) {
      if (options.signal?.aborted) throw error;
      results.push({ ...target, status: "error", latencyMs: 0, error: error instanceof Error ? error.message : "Provider check could not finish." });
    }
    options.onProgress?.([...results], targets.length);
  }
  return results;
}

export function formatProviderReport(results: ProviderHealthResult[], total = results.length) {
  const healthy = results.filter(result => result.status === "success").length;
  return [
    `## AI model health — ${results.length}/${total} checked`,
    `${healthy} working · ${results.length - healthy} need attention`, "",
    ...results.flatMap(result => [
      `### ${result.status === "success" ? "WORKING" : result.status === "missing" ? "NOT CONFIGURED" : "NEEDS ATTENTION"} — ${result.provider}`,
      `${result.model ?? "Model unavailable"} · ${result.secretName}`,
      `HTTP ${result.httpStatus ?? "unknown"} · ${result.latencyMs} ms${result.checkedAt ? ` · ${result.checkedAt}` : ""}`,
      result.status === "success" ? result.output ?? "Response received." : result.error ?? "Request failed.", "",
    ]),
    "Cloudflare Workers AI is image-only and is excluded from text checks. Results reflect this check, not guaranteed future availability.",
  ].join("\n");
}