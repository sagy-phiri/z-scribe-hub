import { useAiMode } from "@/hooks/useAiMode";
import { AlertTriangle, Info } from "lucide-react";

/**
 * Sticky banner shown when AI is in limited or no_ai mode.
 * Never blocks the UI — students can keep studying with cached content.
 */
const AiStatusBanner = () => {
  const { mode, loading } = useAiMode();
  if (loading || mode === "full") return null;

  const isNoAi = mode === "no_ai";
  return (
    <div
      role="status"
      className={`px-4 py-2 text-xs flex items-center gap-2 border-b ${
        isNoAi
          ? "bg-destructive/10 border-destructive/30 text-destructive-foreground"
          : "bg-stat-amber/10 border-stat-amber/30 text-foreground"
      }`}
    >
      {isNoAi ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> : <Info className="h-3.5 w-3.5 shrink-0" />}
      <span className="leading-tight">
        {isNoAi
          ? "AI help is temporarily paused, but Z-Scribe still works. Continue with summaries, practice questions, model answers, and progress tracking."
          : "AI help is in limited mode to keep Z-Scribe fast for everyone. Saved summaries and practice keep working as normal."}
      </span>
    </div>
  );
};

export default AiStatusBanner;
