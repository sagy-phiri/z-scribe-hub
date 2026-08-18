import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity, RefreshCcw } from "lucide-react";
import { aiHealth, type AiHealth } from "@/lib/ai";

/** Admin-only status card for the unified AI service layer (`ai` edge function). */
const AiServiceHealth = () => {
  const [health, setHealth] = useState<AiHealth | null>(null);
  const [loading, setLoading] = useState(false);

  const check = async () => {
    setLoading(true);
    setHealth(await aiHealth());
    setLoading(false);
  };

  useEffect(() => {
    check();
  }, []);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-primary" strokeWidth={1.75} />
          AI Service Layer
        </CardTitle>
        <Button size="sm" variant="outline" onClick={check} disabled={loading} className="gap-1.5">
          <RefreshCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
          Check
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!health ? (
          <p className="text-xs text-muted-foreground">Checking provider…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={health.ok ? "default" : "destructive"}>
                {health.ok ? "Reachable" : "Unavailable"}
              </Badge>
              <Badge variant="secondary">provider: {health.provider}</Badge>
              <Badge variant="secondary">model: {health.model}</Badge>
              {health.modelAvailable === false && <Badge variant="destructive">model missing</Badge>}
            </div>
            {health.message && <p className="text-xs text-muted-foreground">{health.message}</p>}
            {health.models && health.models.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Installed models: {health.models.slice(0, 8).join(", ")}
                {health.models.length > 8 ? "…" : ""}
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Switch providers with the <code>AI_PROVIDER</code> backend setting (<code>cloud</code> or{" "}
              <code>ollama</code>). No frontend change needed.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default AiServiceHealth;
