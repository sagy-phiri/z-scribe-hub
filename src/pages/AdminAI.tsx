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
  Activity,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Gauge,
  KeyRound,
  Link2,
  Play,
  RefreshCcw,
  Server,
  Sparkles,
  Timer,
  XCircle,
} from "lucide-react";

type AiSettings = {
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
  { key: "summary_generation_enabled", label: "Summary generation", hint: "AI study summaries on demand" },
  { key: "question_generation_enabled", label: "Question generation", hint: "Practice question creation" },
  { key: "auto_summary_generation_enabled", label: "Auto summaries", hint: "Background summary seeding" },
  { key: "auto_question_generation_enabled", label: "Auto questions", hint: "Background examiner engine" },
  { key: "scanner_enabled", label: "Scanner (OCR)", hint: "Photo → text (OCR only, no vision AI)" },
];

const MetricRow = ({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Server;
  label: string;
  value: React.ReactNode;
}) => (
  <div className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-card/60 px-3 py-2.5">
    <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      {label}
    </span>
    <span className="max-w-[60%] break-words text-right text-xs font-semibold">{value}</span>
  </div>
);

const AdminAI = () => {
  const [health, setHealth] = useState<AiHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<AiTestResult | null>(null);
  const [testPrompt, setTestPrompt] = useState("Say hello and confirm you are the Z-Scribe AI model.");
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
      toast.success("Saved");
    }
  };

  const connected = health?.ok === true;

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

        <header className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">AI Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure the Ollama endpoint and test the AI connection used by the app.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="gap-1.5">
              <Sparkles className="h-3 w-3" strokeWidth={1.75} />
              Active provider: Ollama
            </Badge>
            <Badge variant={connected ? "default" : "destructive"} className="gap-1.5">
              {connected ? (
                <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
              ) : (
                <XCircle className="h-3 w-3" strokeWidth={1.75} />
              )}
              {checking ? "Checking…" : connected ? "Connected" : "Disconnected"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            All app queries are routed through Ollama. Cloud providers and Lovable AI are switched off. Start{" "}
            <code>ollama serve</code> locally or verify your tunnel before testing.
          </p>
        </header>

        {/* Metrics & configuration */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4 text-primary" strokeWidth={1.75} />
              Metrics &amp; configuration
            </CardTitle>
            <Button size="sm" variant="outline" onClick={loadHealth} disabled={checking} className="gap-1.5">
              <RefreshCcw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} strokeWidth={1.75} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            <MetricRow
              icon={Activity}
              label="Connection status"
              value={
                <span className={connected ? "text-emerald-600" : "text-destructive"}>
                  {checking ? "Checking…" : connected ? "Connected" : "Disconnected"}
                </span>
              }
            />
            <MetricRow icon={Cpu} label="Selected model" value={health?.model ?? "—"} />
            <MetricRow
              icon={KeyRound}
              label="API key status"
              value={health?.apiKeySet ? "API key set" : "No API key (open endpoint)"}
            />
            <MetricRow icon={Link2} label="Endpoint / base URL" value={health?.baseUrl ?? "—"} />
            <MetricRow
              icon={Timer}
              label="Last response time"
              value={test?.latencyMs != null ? `${test.latencyMs} ms` : "No test run yet"}
            />
            <MetricRow
              icon={Server}
              label="Tokens (prompt / completion)"
              value={
                test?.ok && (test.promptTokens != null || test.completionTokens != null)
                  ? `${test.promptTokens ?? "?"} / ${test.completionTokens ?? "?"}`
                  : "No test run yet"
              }
            />
            {health?.message && (
              <p className="sm:col-span-2 text-xs text-muted-foreground">{health.message}</p>
            )}
            {health?.models && health.models.length > 0 && (
              <p className="sm:col-span-2 text-[11px] text-muted-foreground">
                Available models: {health.models.slice(0, 10).join(", ")}
                {health.models.length > 10 ? "…" : ""}
              </p>
            )}
            <p className="sm:col-span-2 text-[11px] text-muted-foreground">
              The endpoint, model and API key live in secure backend settings (<code>OLLAMA_BASE_URL</code>,{" "}
              <code>OLLAMA_MODEL</code>, <code>OLLAMA_API_KEY</code>) so keys are never exposed to the browser.
            </p>
          </CardContent>
        </Card>

        {/* Connection test */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Play className="h-4 w-4 text-primary" strokeWidth={1.75} />
              Test Ollama connection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="test-prompt" className="text-xs">
                Test prompt
              </Label>
              <Input
                id="test-prompt"
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Say hello"
              />
            </div>
            <Button onClick={runTest} disabled={testing} className="w-full gap-2 sm:w-auto">
              {testing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <Play className="h-4 w-4" strokeWidth={1.75} />
              )}
              {testing ? "Running…" : "Run connection test"}
            </Button>

            <div className="space-y-1.5">
              <Label className="text-xs">Execution output</Label>
              <div className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-border/60 bg-muted/40 p-3 text-xs">
                {testing
                  ? "Waiting for the model…"
                  : test
                    ? test.ok
                      ? test.output || "(empty response)"
                      : test.message
                    : "Run a test to see the raw response here."}
              </div>
            </div>

            {test && (
              <div className="space-y-1.5">
                <Label className="text-xs">Debug details</Label>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  <div>provider: {test.provider ?? "ollama"}</div>
                  <div>model: {test.model ?? health?.model ?? "—"}</div>
                  <div>endpoint: {test.baseUrl ?? health?.baseUrl ?? "—"}</div>
                  <div>api key: {(test.apiKeySet ?? health?.apiKeySet) ? "set" : "not set"}</div>
                  <div>latency: {test.latencyMs != null ? `${test.latencyMs} ms` : "—"}</div>
                  {test.detail && <div className="mt-1 text-destructive">detail: {test.detail}</div>}
                </div>
              </div>
            )}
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
                  AI diagram generation and photo-vision reading are permanently off in Ollama-only mode — the text
                  model cannot produce or read images. Cached diagrams and OCR still work.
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
