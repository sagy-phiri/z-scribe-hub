import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import LivingLayout from "@/components/LivingLayout";
import Seo from "@/components/Seo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { aiHealth, aiTest, type AiHealth, type AiTestResult } from "@/lib/ai";
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  KeyRound,
  Link2,
  Play,
  RefreshCcw,
  Server,
  ShieldCheck,
  Sparkles,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";

type AiSettings = {
  autonomous_generation_enabled: boolean;
  auto_diagram_generation_enabled: boolean;
  auto_video_generation_enabled: boolean;
  ai_enabled: boolean;
  ai_mode: "auto" | "full" | "limited" | "no_ai";
  daily_global_ai_calls_limit: number | null;
  summary_generation_enabled: boolean;
  question_generation_enabled: boolean;
  auto_summary_generation_enabled: boolean;
  auto_question_generation_enabled: boolean;
  scanner_enabled: boolean;
};

const FEATURE_TOGGLES: { key: keyof AiSettings; label: string; hint: string }[] = [
  { key: "autonomous_generation_enabled", label: "All autonomous engines", hint: "Background generation stays off until you turn it back on" },
  { key: "auto_diagram_generation_enabled", label: "Auto diagrams", hint: "Background missing-figure generation and review" },
  { key: "auto_video_generation_enabled", label: "Auto videos", hint: "Background video discovery" },
  { key: "summary_generation_enabled", label: "Summary generation", hint: "AI study summaries on demand" },
  { key: "question_generation_enabled", label: "Question generation", hint: "Practice question creation" },
  { key: "auto_summary_generation_enabled", label: "Auto summaries", hint: "Background summary seeding" },
  { key: "auto_question_generation_enabled", label: "Auto questions", hint: "Background examiner engine" },
  { key: "scanner_enabled", label: "Scanner (OCR)", hint: "Photo → text (OCR only, no vision AI)" },
];

const OLLAMA_TUNNEL_URL = "https://swept-scenic-reassure.ngrok-free.dev";

const MetricCard = ({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Server;
  label: string;
  children: React.ReactNode;
}) => (
  <div className="rounded-xl border border-border/60 bg-card px-4 py-3.5">
    <span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      {label}
    </span>
    <div className="break-words text-sm font-semibold">{children}</div>
  </div>
);

const DebugRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 border-b border-border/40 px-4 py-2.5 last:border-b-0">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="max-w-[65%] break-all text-right text-xs font-medium">{value}</span>
  </div>
);

const AdminAI = () => {
  const [health, setHealth] = useState<AiHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<AiTestResult | null>(null);
  const [testPrompt, setTestPrompt] = useState("Summarize the function of the cell membrane in 2 sentences.");
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [saving, setSaving] = useState(false);

  const loadHealth = async () => {
    setChecking(true);
    setHealth(await aiHealth());
    setChecking(false);
  };

  const loadSettings = async () => {
    const { data } = await supabase.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (data) setSettings(data as unknown as AiSettings);
  };

  useEffect(() => {
    loadHealth();
    loadSettings();
  }, []);

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    const result = await aiTest(testPrompt);
    setTest(result);
    setTesting(false);
    if (result.ok) toast.success(`AI responded in ${result.latencyMs ?? 0} ms`);
    else toast.error(result.message ?? "Connection test failed");
    loadHealth();
  };

  const patchSettings = async (patch: Partial<AiSettings>) => {
    if (!settings) return;
    setSettings({ ...settings, ...patch });
    setSaving(true);
    const { error } = await (supabase as any).from("ai_settings").update(patch).eq("id", 1);
    setSaving(false);
    if (error) {
      toast.error("Could not save that setting.");
      loadSettings();
    } else {
      if (patch.autonomous_generation_enabled === false) {
        const [questions, summaries] = await Promise.all([
          supabase.from("autonomous_engine_state").update({ running: false, continuous_generation: false, paused_reason: "Paused in AI Settings" }).eq("id", 1),
          supabase.from("batch_generation_jobs").update({ status: "paused" }).eq("job_type", "summaries").eq("status", "running"),
        ]);
        if (questions.error || summaries.error) toast.warning("Background generation is off, but some job labels could not refresh.");
      }
      toast.success("Saved");
    }
  };

  const connected = health?.ok === true;
  const apiKeySet = test?.apiKeySet ?? health?.apiKeySet ?? false;
  const model = test?.model ?? health?.model ?? "—";
  const baseUrl = test?.baseUrl ?? health?.baseUrl ?? "—";
  const totalTokens = test?.totalTokens ?? null;

  return (
    <LivingLayout>
      <Seo
        title="AI Settings — Z-Scribe Study Hub"
        description="Configure the Ollama endpoint and test the AI connection powering Z-Scribe."
        path="/admin/ai"
      />

      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pb-28 pt-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Back to Z-Scribe
        </Link>

        <header className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight">AI Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure the Ollama endpoint and test the AI connection used by the app.
          </p>
        </header>

        {/* Active provider banner */}
        <div className="rounded-2xl border border-amber-300/60 bg-amber-50/60 px-4 py-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
            Active provider: Ollama Local API
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Lovable Cloud Ollama tunnel: <code>{OLLAMA_TUNNEL_URL}</code>. Hosted AI requests use this only after
            <code> OLLAMA_BASE_URL</code> is set in the Lovable Cloud Edge Function environment.
          </p>
        </div>

        {/* Ollama configuration */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Ollama configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Model</Label>
                <Input value={model} readOnly className="bg-muted/30" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Endpoint / base URL</Label>
                <Input value={baseUrl} readOnly className="bg-muted/30" />
              </div>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              These values live in backend environment variables (<code>OLLAMA_BASE_URL</code>, <code>OLLAMA_MODEL</code>,{" "}
              <code>OLLAMA_API_KEY</code>, and optional <code>OLLAMA_NUM_CTX</code>) so keys are never exposed to the browser.
              Local servers need no API key; requests are limited to a 4,096-token context. The endpoint shown above in
              connection metrics is the value currently active on the Edge Function.
            </div>
          </CardContent>
        </Card>

        {/* Metrics & configuration */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-base">Metrics &amp; configuration</CardTitle>
            <Button size="sm" variant="outline" onClick={loadHealth} disabled={checking} className="gap-1.5">
              <RefreshCcw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} strokeWidth={1.75} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <MetricCard icon={ShieldCheck} label="Connection status">
              {checking ? (
                <span className="text-muted-foreground">Checking…</span>
              ) : connected ? (
                <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
                  Connected
                </Badge>
              ) : (
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="h-3 w-3" strokeWidth={1.75} />
                  Disconnected
                </Badge>
              )}
            </MetricCard>
            <MetricCard icon={Cpu} label="Selected model">
              {model}
            </MetricCard>
            <MetricCard icon={KeyRound} label="API key status">
              {apiKeySet ? "API key set" : "API key missing"}
            </MetricCard>
            <MetricCard icon={Link2} label="Endpoint / base URL">
              {baseUrl}
            </MetricCard>
            <MetricCard icon={Timer} label="Last response time">
              {test?.latencyMs != null ? `${test.latencyMs} ms` : "No test run yet"}
            </MetricCard>
            <MetricCard icon={Server} label="Tokens (prompt / completion)">
              {test?.ok && (test.promptTokens != null || test.completionTokens != null)
                ? `${test.promptTokens ?? "?"} / ${test.completionTokens ?? "?"}${totalTokens ? ` · total ${totalTokens}` : ""}`
                : "No test run yet"}
            </MetricCard>
            {health?.message && (
              <p className="text-xs text-muted-foreground sm:col-span-2">{health.message}</p>
            )}
            {health?.models && health.models.length > 0 && (
              <p className="text-[11px] text-muted-foreground sm:col-span-2">
                Available models: {health.models.slice(0, 10).join(", ")}
                {health.models.length > 10 ? "…" : ""}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Test Ollama connection */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Test Ollama connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="test-prompt" className="text-xs">
                Test prompt
              </Label>
              <Textarea
                id="test-prompt"
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Ask the model something…"
                className="min-h-20 resize-y"
              />
            </div>
            <div className="flex justify-end">
              <Button onClick={runTest} disabled={testing} className="gap-2">
                {testing ? (
                  <RefreshCcw className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={1.75} />
                )}
                {testing ? "Running…" : "Run connection test"}
              </Button>
            </div>

            {/* Execution output */}
            <div className="rounded-xl border border-border/60">
              <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">Execution output</span>
                {test && (
                  <>
                    <Badge variant="outline" className="text-[11px]">Ollama API</Badge>
                    {test.model && <Badge variant="outline" className="text-[11px]">{test.model}</Badge>}
                    {test.httpStatus != null && (
                      <Badge
                        className={
                          test.httpStatus >= 200 && test.httpStatus < 300
                            ? "bg-emerald-600 text-white hover:bg-emerald-600 text-[11px]"
                            : "text-[11px]"
                        }
                        variant={test.httpStatus >= 200 && test.httpStatus < 300 ? "default" : "destructive"}
                      >
                        {test.httpStatus} {test.httpStatus >= 200 && test.httpStatus < 300 ? "OK" : ""}
                      </Badge>
                    )}
                    {test.latencyMs != null && (
                      <Badge variant="outline" className="text-[11px]">{test.latencyMs} ms</Badge>
                    )}
                  </>
                )}
              </div>
              <div className="max-h-64 overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-xs leading-relaxed">
                {testing
                  ? "Waiting for the model…"
                  : test
                    ? test.ok
                      ? test.output || "(empty response)"
                      : `${test.message}${test.detail ? `\n\n${test.detail}` : ""}`
                    : "Run a test to see the raw response here."}
              </div>
            </div>

            {/* Debug / headers */}
            <div className="rounded-xl border border-border/60">
              <p className="border-b border-border/60 px-4 py-2.5 text-xs font-semibold">Debug / headers</p>
              {test ? (
                <div>
                  <DebugRow label="Provider" value={test.provider ?? "ollama"} />
                  <DebugRow label="Endpoint" value={test.endpoint ?? (test.baseUrl ? `${test.baseUrl}/v1/chat/completions` : "—")} />
                  <DebugRow label="Auth header sent" value={test.authHeaderSent ?? (apiKeySet ? "Bearer •••" : "none")} />
                  <DebugRow label="Header source" value={test.headerSource ?? (apiKeySet ? "OLLAMA_API_KEY" : "none")} />
                  <DebugRow label="HTTP status" value={test.httpStatus != null ? String(test.httpStatus) : "—"} />
                  <DebugRow label="Total tokens" value={totalTokens != null ? String(totalTokens) : "—"} />
                </div>
              ) : (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  Header details appear here after a test run.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* App AI controls */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" strokeWidth={1.75} />
              App AI features
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!settings ? (
              <p className="text-xs text-muted-foreground">Loading settings…</p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium">AI enabled</p>
                    <p className="text-xs text-muted-foreground">Master switch for every AI feature</p>
                  </div>
                  <Switch
                    checked={settings.ai_enabled}
                    disabled={saving}
                    onCheckedChange={(v) => patchSettings({ ai_enabled: v })}
                  />
                </div>
                <Separator />
                {FEATURE_TOGGLES.map((t) => (
                  <div
                    key={String(t.key)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium">{t.label}</p>
                      <p className="text-xs text-muted-foreground">{t.hint}</p>
                    </div>
                    <Switch
                      checked={Boolean(settings[t.key])}
                      disabled={saving || !settings.ai_enabled}
                      onCheckedChange={(v) => patchSettings({ [t.key]: v } as Partial<AiSettings>)}
                    />
                  </div>
                ))}
                <p className="text-[11px] text-muted-foreground">
                  Chat photo analysis uses Ollama and requires a vision-capable model. Diagram image generation uses a
                  separate image provider; cached diagrams and OCR still work.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </LivingLayout>
  );
};

export default AdminAI;
