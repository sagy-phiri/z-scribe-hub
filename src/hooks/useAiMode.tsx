import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AiMode = "full" | "limited" | "no_ai";

interface AiModeState {
  mode: AiMode;
  loading: boolean;
  scannerEnabled: boolean;
  visionEnabled: boolean;
}

// Resolves the current AI mode by calling the compute_ai_mode RPC. Falls back to "no_ai"
// when anything errors so the UI degrades safely.
export function useAiMode(): AiModeState {
  const [state, setState] = useState<AiModeState>({
    mode: "full", loading: true, scannerEnabled: false, visionEnabled: false,
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [{ data: modeData }, { data: settings }] = await Promise.all([
          (supabase.rpc as any)("compute_ai_mode"),
          supabase.from("ai_settings").select("scanner_enabled,vision_ai_enabled").eq("id", 1).maybeSingle(),
        ]);
        if (cancelled) return;
        setState({
          mode: ((modeData as AiMode) || "no_ai"),
          loading: false,
          scannerEnabled: !!settings?.scanner_enabled,
          visionEnabled: !!settings?.vision_ai_enabled,
        });
      } catch {
        if (!cancelled) setState({ mode: "no_ai", loading: false, scannerEnabled: false, visionEnabled: false });
      }
    };
    load();

    // Re-evaluate when settings change (admin override) or every 60s as a safety net.
    // Unique channel name avoids "callbacks after subscribe" errors under StrictMode double-mount.
    const channel = supabase
      .channel(`ai_settings_changes_${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "ai_settings" }, load)
      .subscribe();
    const interval = window.setInterval(load, 60_000);

    return () => { cancelled = true; supabase.removeChannel(channel); clearInterval(interval); };
  }, []);

  return state;
}
