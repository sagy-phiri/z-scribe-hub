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
  ollama_mode: "cloud" | "custom";
  ollama_base_url: string;
  ollama_model: string;
  ollama_temperature: number;
};

type OllamaConfigDraft = Pick<AiSettings, "ollama_mode" | "ollama_base_url" | "ollama_model" | "ollama_temperature">;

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

const OLLAMA_CLOUD_URL = "https://ollama.com";
const OLLAMA_CUSTOM_DEFAULT = "https://swept-scenic-reassure.ngrok-free.dev";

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
  const [ollamaDraft, setOllamaDraft] = useState<OllamaConfigDraft>({
    ollama_mode: "cloud",
    ollama_base_url: OLLAMA_CLOUD_URL,
    ollama_model: "llama3.2:latest",
    ollama_temperature: 0.2,
  });

  const loadHealth = async () => {
    setChecking(true);
    setHealth(await aiHealth());
    setChecking(false);
  };

  const loadSettings = async () => {
    const { data } = await supabase.from("ai_settings").select("*").eq("id", 1).maybeSingle();
    if (data) {
      const saved = data as unknown as AiSettings;
      setSettings(saved);
      setOllamaDraft({
        ollama_mode: saved.ollama_mode ?? "cloud",
        ollama_base_url: saved.ollama_base_url || (saved.ollama_mode === "custom" ? OLLAMA_CUSTOM_DEFAULT : OLLAMA_CLOUD_URL),
        ollama_model: saved.ollama_model || "llama3.2:latest",
        ollama_temperature: Number.isFinite(saved.ollama_temperature) ? saved.ollama_temperature : 0.2,
      });
    }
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
    const { error } = await supabase.from("ai_settings").update(patch).eq("id", 1);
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

  const saveOllamaConfig = async () => {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(ollamaDraft.ollama_base_url.trim());
    } catch {
      toast.error("Enter a valid Ollama server URL.");
      return;
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
      toast.error("The Ollama URL must use HTTP or HTTPS and must not contain credentials.");
      return;
    }
    if (!ollamaDraft.ollama_model.trim()) {
      toast.error("Enter an Ollama model name.");
      return;
    }

    setSaving(true);
    const configPatch = {
      ollama_mode: ollamaDraft.ollama_mode,
      ollama_base_url: `${parsedUrl.origin}${parsedUrl.pathname}`.replace(/\/+$/, ""),
      ollama_model: ollamaDraft.ollama_model.trim(),
      ollama_temperature: Math.max(0, Math.min(2, Number(ollamaDraft.ollama_temperature) || 0)),
    };
    const { error } = await supabase.from("ai_settings").update(configPatch).eq("id", 1);
    if (!error) {
      const { error: providerError } = await supabase
        .from("ai_provider_status")
        .update({ enabled: true })
        .eq("provider", "ollama");
      if (providerError) {
        setSaving(false);
        toast.error("Ollama settings saved, but the provider could not be enabled.");
        await loadSettings();
        return;
      }
      setSettings((current) => current ? { ...current, ...configPatch } : current);
      toast.success("Ollama settings saved. Checking the connection…");
      await loadHealth();
    } else {
      toast.error("Could not save Ollama settings. Check your admin permissions.");
      await loadSettings();
    }
    setSaving(false);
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
            Ollama route: {ollamaDraft.ollama_mode === "cloud" ? "Ollama Cloud" : "My own server"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Text generation tries this Ollama endpoint first, then enabled providers with keys configured in Edge Function secrets.
            Provider keys are never stored in the browser or database.
          </p>
        </div>

        {/* Ollama configuration */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Provider and server</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Ollama server mode">
              <Button
                type="button"
                variant={ollamaDraft.ollama_mode === "cloud" ? "default" : "outline"}
                disabled={saving}
                onClick={() => setOllamaDraft((current) => ({
                  ...current,
                  ollama_mode: "cloud",
                  ollama_base_url: current.ollama_mode === "cloud" ? current.ollama_base_url : OLLAMA_CLOUD_URL,
                }))}
              >
                Ollama Cloud
              </Button>
              <Button
                type="button"
                variant={ollamaDraft.ollama_mode === "custom" ? "default" : "outline"}
                disabled={saving}
                onClick={() => setOllamaDraft((current) => ({
                  ...current,
                  ollama_mode: "custom",
                  ollama_base_url: current.ollama_mode === "custom" ? current.ollama_base_url : OLLAMA_CUSTOM_DEFAULT,
                }))}
              >
                My own server
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ollama-model" className="text-xs">Model name</Label>
                <Input
                  id="ollama-model"
                  value={ollamaDraft.ollama_model}
                  onChange={(event) => setOllamaDraft((current) => ({ ...current, ollama_model: event.target.value }))}
                  placeholder="llama3.2:latest"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ollama-url" className="text-xs">Server base URL</Label>
                <Input
                  id="ollama-url"
                  value={ollamaDraft.ollama_base_url}
                  onChange={(event) => setOllamaDraft((current) => ({ ...current, ollama_base_url: event.target.value }))}
                  placeholder="https://your-tunnel.ngrok-free.dev"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ollama-temperature" className="text-xs">Temperature (0–2)</Label>
                <Input
                  id="ollama-temperature"
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={ollamaDraft.ollama_temperature}
                  onChange={(event) => setOllamaDraft((current) => ({
                    ...current,
                    ollama_temperature: Number(event.target.value),
                  }))}
                />
              </div>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              Cloud Edge Functions cannot reach <code>localhost</code> on your computer. For your own server, use its public HTTPS tunnel URL.
              Ollama Cloud credentials and other provider keys stay in Edge Function secrets; local requests use a bounded context.
            </div>
            <div className="flex justify-end">
              <Button onClick={saveOllamaConfig} disabled={saving} className="gap-2">
                {saving ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {saving ? "Saving…" : "Save & re-check"}
              </Button>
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
              {apiKeySet ? "Ollama key set" : ollamaDraft.ollama_mode === "cloud" ? "Ollama key missing" : "Not required for local"}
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
            {health?.configuredProviders && (
              <div className="sm:col-span-2">
                <p className="mb-1 text-[11px] text-muted-foreground">Fallback providers available on the server</p>
                <div className="flex flex-wrap gap-1.5">
                  {health.configuredProviders.map((provider) => (
                    <Badge key={provider} variant="outline" className="text-[11px]">{provider}</Badge>
                  ))}
                  {health.configuredProviders.length === 0 && (
                    <span className="text-xs text-muted-foreground">No fallback provider secrets detected.</span>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Test Ollama connection */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Test AI provider chain</CardTitle>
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
                    <Badge variant="outline" className="text-[11px]">{test.provider ?? "Configured provider"}</Badge>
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
