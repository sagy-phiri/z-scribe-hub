import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { humanizeAiError } from "@/lib/aiErrors";
import AiServiceHealth from "@/components/AiServiceHealth";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ChevronUp,
  ChevronDown,
  Shield,
  Activity,
  CheckCircle2,
  XCircle,
  ImageIcon,
  Type,
  RefreshCcw,
} from "lucide-react";

type Settings = {
  ai_enabled: boolean;
  ai_mode: "auto" | "full" | "limited" | "no_ai";
  daily_global_ai_calls_limit: number;
  lovable_ai_fallback_enabled: boolean;
  default_provider_priority: string[];
  default_image_provider_priority?: string[];
  free_daily_text_limit: number;
  teacher_daily_text_limit: number;
  admin_daily_text_limit: number;
  summary_generation_enabled: boolean;
  question_generation_enabled: boolean;
  auto_summary_generation_enabled: boolean;
  auto_question_generation_enabled: boolean;
  scanner_enabled: boolean;
  vision_ai_enabled: boolean;
};

type ProviderStatus = {
  provider: string;
  enabled: boolean;
  last_error: string | null;
  last_failure_at: string | null;
  last_success_at: string | null;
  success_count: number;
  failure_count: number;
};

type ProviderMeta = {
  id: string;
  label: string;
  secretNames: string[];
  capability: "text" | "image" | "both";
  note?: string;
};

const TEXT_PROVIDERS: ProviderMeta[] = [
  {
    id: "gemini",
    label: "Gemini",
    secretNames: ["GEMINI_API_KEY", "Gemini_API_Key", "Germini_API_KEY", "GOOGLE_API_KEY"],
    capability: "both",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    secretNames: ["OPENROUTER_API_KEY"],
    capability: "text",
  },
  {
    id: "groq",
    label: "Groq",
    secretNames: ["GROQ_API_KEY"],
    capability: "text",
  },
  {
    id: "mistral",
    label: "Mistral",
    secretNames: ["MISTRAL_API_KEY"],
    capability: "text",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    secretNames: ["DEEPSEEK_API_KEY"],
    capability: "text",
  },
  {
    id: "openai",
    label: "OpenAI",
    secretNames: ["OPENAI_API_KEY"],
    capability: "both",
  },
  {
    id: "qwen",
    label: "Qwen",
    secretNames: ["QWEN_API_KEY", "DASHSCOPE_API_KEY"],
    capability: "text",
  },
  {
    id: "together",
    label: "Together AI",
    secretNames: ["TOGETHER_API_KEY"],
    capability: "both",
  },
  {
    id: "fireworks",
    label: "Fireworks",
    secretNames: ["FIREWORKS_API_KEY"],
    capability: "text",
  },
  {
    id: "cerebras",
    label: "Cerebras",
    secretNames: ["CEREBRAS_API_KEY"],
    capability: "text",
  },
  {
    id: "nvidia",
    label: "NVIDIA",
    secretNames: ["NVIDIA_API_KEY"],
    capability: "text",
  },
  {
    id: "cohere",
    label: "Cohere",
    secretNames: ["COHERE_API_KEY"],
    capability: "text",
  },
  {
    id: "huggingface",
    label: "Hugging Face",
    secretNames: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    capability: "both",
  },
  {
    id: "replicate_text",
    label: "Replicate Text",
    secretNames: ["REPLICATE_API_TOKEN"],
    capability: "text",
    note: "Only works if REPLICATE_TEXT_MODEL is set.",
  },
  {
    id: "lovable",
    label: "Lovable",
    secretNames: ["LOVABLE_API_KEY"],
    capability: "both",
    note: "Last-resort fallback.",
  },
];

const IMAGE_PROVIDERS: ProviderMeta[] = [
  {
    id: "openai",
    label: "OpenAI Images",
    secretNames: ["OPENAI_API_KEY"],
    capability: "image",
  },
  {
    id: "gemini",
    label: "Gemini Images",
    secretNames: ["GEMINI_API_KEY", "Gemini_API_Key", "Germini_API_KEY", "GOOGLE_API_KEY"],
    capability: "image",
  },
  {
    id: "replicate",
    label: "Replicate Images",
    secretNames: ["REPLICATE_API_TOKEN"],
    capability: "image",
  },
  {
    id: "together",
    label: "Together Images",
    secretNames: ["TOGETHER_API_KEY"],
    capability: "image",
  },
  {
    id: "huggingface",
    label: "Hugging Face Images",
    secretNames: ["HUGGINGFACE_API_KEY", "HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY"],
    capability: "image",
  },
  {
    id: "lovable",
    label: "Lovable Images",
    secretNames: ["LOVABLE_API_KEY"],
    capability: "image",
  },
];

const DEFAULT_TEXT_PRIORITY = TEXT_PROVIDERS.map((p) => p.id);

const DEFAULT_IMAGE_PRIORITY = IMAGE_PROVIDERS.map((p) => p.id);

const ALL_PROVIDER_IDS = [...new Set([...DEFAULT_TEXT_PRIORITY, ...DEFAULT_IMAGE_PRIORITY])];

const providerLabel = (id: string) => {
  const text = TEXT_PROVIDERS.find((p) => p.id === id);
  const image = IMAGE_PROVIDERS.find((p) => p.id === id);

  return text?.label || image?.label || id;
};

const providerSecrets = (id: string) => {
  const text = TEXT_PROVIDERS.find((p) => p.id === id);
  const image = IMAGE_PROVIDERS.find((p) => p.id === id);

  return text?.secretNames || image?.secretNames || [];
};

const emptyStatus = (provider: string): ProviderStatus => ({
  provider,
  enabled: true,
  last_error: null,
  last_failure_at: null,
  last_success_at: null,
  success_count: 0,
  failure_count: 0,
});

const AdminAI = () => {
  const { user } = useAuth();

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [summaries, setSummaries] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [usage, setUsage] = useState<{ provider: string; n: number }[]>([]);
  const [busy, setBusy] = useState(false);

  const textPriority = useMemo(() => {
    const saved = Array.isArray(settings?.default_provider_priority) ? settings.default_provider_priority : [];
    return [...new Set([...saved, ...DEFAULT_TEXT_PRIORITY])].filter(Boolean);
  }, [settings]);

  const imagePriority = useMemo(() => {
    const saved = Array.isArray(settings?.default_image_provider_priority)
      ? settings.default_image_provider_priority
      : [];

    return [...new Set([...saved, ...DEFAULT_IMAGE_PRIORITY])].filter(Boolean);
  }, [settings]);

  const providerMap = useMemo(() => {
    const map = new Map<string, ProviderStatus>();

    providers.forEach((p) => {
      map.set(p.provider, p);
    });

    ALL_PROVIDER_IDS.forEach((id) => {
      if (!map.has(id)) map.set(id, emptyStatus(id));
    });

    return map;
  }, [providers]);

  useEffect(() => {
    if (!user) return;

    (async () => {
      const { data: roleRows } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "super_admin", "content_editor"]);

      const roleSet = new Set((roleRows || []).map((r: any) => r.role));

      const allowed =
        roleSet.has("admin") ||
        roleSet.has("super_admin") ||
        roleSet.has("content_editor");

      setIsAdmin(allowed);

      if (!allowed) return;

      await refresh();
    })();
  }, [user]);

  const refresh = async () => {
    setBusy(true);

    const [{ data: s }, { data: p }, { data: sums }, { data: qs }, { data: u }] = await Promise.all([
      supabase.from("ai_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("ai_provider_status").select("*").order("provider"),
      supabase.from("zscribe_summaries").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("zscribe_questions").select("*").order("created_at", { ascending: false }).limit(50),
      supabase
        .from("ai_usage")
        .select("provider")
        .gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
    ]);

    setBusy(false);

    if (s) {
      const incoming = s as any;

      setSettings({
        ...incoming,
        default_provider_priority: Array.isArray(incoming.default_provider_priority)
          ? incoming.default_provider_priority
          : DEFAULT_TEXT_PRIORITY,
        default_image_provider_priority: Array.isArray(incoming.default_image_provider_priority)
          ? incoming.default_image_provider_priority
          : DEFAULT_IMAGE_PRIORITY,
      });
    }

    if (p) {
      const rows = p as ProviderStatus[];
      const map = new Map(rows.map((row) => [row.provider, row]));

      const merged = ALL_PROVIDER_IDS.map((id) => map.get(id) || emptyStatus(id));

      rows.forEach((row) => {
        if (!merged.some((x) => x.provider === row.provider)) merged.push(row);
      });

      setProviders(merged);
    }

    setSummaries(sums || []);
    setQuestions(qs || []);

    const counts: Record<string, number> = {};

    (u || []).forEach((r: any) => {
      const key = r.provider || "unknown";
      counts[key] = (counts[key] || 0) + 1;
    });

    setUsage(
      Object.entries(counts)
        .map(([provider, n]) => ({ provider, n }))
        .sort((a, b) => b.n - a.n),
    );
  };

  const updateSettings = async (patch: Partial<Settings>) => {
    if (!settings) return;

    const next = { ...settings, ...patch };

    setSettings(next);

    const { error } = await (supabase as any).from("ai_settings").update(patch).eq("id", 1);

    if (error) {
      toast.error(error.message);
      refresh();
    } else {
      toast.success("Saved");
    }
  };

  const moveTextProvider = (idx: number, dir: -1 | 1) => {
    const arr = [...textPriority];
    const j = idx + dir;

    if (j < 0 || j >= arr.length) return;

    [arr[idx], arr[j]] = [arr[j], arr[idx]];

    updateSettings({ default_provider_priority: arr });
  };

  const moveImageProvider = (idx: number, dir: -1 | 1) => {
    const arr = [...imagePriority];
    const j = idx + dir;

    if (j < 0 || j >= arr.length) return;

    [arr[idx], arr[j]] = [arr[j], arr[idx]];

    updateSettings({ default_image_provider_priority: arr });
  };

  const toggleProvider = async (provider: string, enabled: boolean) => {
    setProviders((prev) => {
      const exists = prev.some((p) => p.provider === provider);

      if (!exists) return [...prev, { ...emptyStatus(provider), enabled }];

      return prev.map((p) => (p.provider === provider ? { ...p, enabled } : p));
    });

    const { error } = await (supabase as any).from("ai_provider_status").upsert(
      {
        provider,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider" },
    );

    if (error) {
      toast.error(error.message);
      refresh();
    } else {
      toast.success(`${provider} ${enabled ? "enabled" : "disabled"}`);
    }
  };

  const syncProviderRows = async () => {
    const rows = ALL_PROVIDER_IDS.map((provider) => ({
      provider,
      enabled: providerMap.get(provider)?.enabled ?? true,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await (supabase as any).from("ai_provider_status").upsert(rows, {
      onConflict: "provider",
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Provider rows synced");
    refresh();
  };

  const setStatus = async (table: "zscribe_summaries" | "zscribe_questions", id: string, status: string) => {
    const { error } = await supabase.from(table).update({ status }).eq("id", id);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(`Marked ${status}`);
      refresh();
    }
  };

  const renderProviderStatus = (providerId: string, mode: "text" | "image") => {
    const p = providerMap.get(providerId) || emptyStatus(providerId);

    const failedRecently =
      p.last_failure_at && (!p.last_success_at || new Date(p.last_failure_at) > new Date(p.last_success_at));

    return (
      <div
        key={`${mode}-${providerId}`}
        className="flex items-center justify-between border rounded-xl px-3 py-3 gap-3"
      >
        <div className="flex items-start gap-2 min-w-0">
          {failedRecently ? (
            <XCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm">{providerId}</span>
              <Badge variant="secondary" className="text-[10px]">
                {providerLabel(providerId)}
              </Badge>
              <Badge variant={mode === "image" ? "default" : "outline"} className="text-[10px]">
                {mode}
              </Badge>
            </div>

            <div className="text-[10px] text-muted-foreground mt-1">
              Secrets: {providerSecrets(providerId).join(", ") || "—"}
            </div>

            <div className="text-[10px] text-muted-foreground mt-1">
              Success: {p.success_count || 0} · Failed: {p.failure_count || 0}
            </div>

            {p.last_error && (() => {
              const f = humanizeAiError(p.last_error);
              const badgeColor =
                f.severity === "error"
                  ? "bg-destructive/15 text-destructive border-destructive/30"
                  : f.severity === "warning"
                  ? "bg-amber-500/15 text-amber-600 border-amber-500/30"
                  : "bg-muted text-muted-foreground border-border";
              return (
                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className={`mt-1 inline-flex items-center gap-1.5 text-[10px] px-2 py-1 rounded-md border max-w-[520px] cursor-help ${badgeColor}`}>
                        <span className="font-semibold">{f.code ? `${f.code} · ` : ""}{f.title}</span>
                        <span className="truncate opacity-80">— {f.message}</span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-sm text-xs space-y-1">
                      <div className="font-semibold">{f.title}{f.code ? ` (${f.code})` : ""}</div>
                      <div>{f.message}</div>
                      {f.hint && <div className="text-muted-foreground">Fix: {f.hint}</div>}
                      <div className="pt-1 border-t border-border/50 text-[10px] text-muted-foreground break-all">
                        Raw: {p.last_error.slice(0, 240)}{p.last_error.length > 240 ? "…" : ""}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            })()}
          </div>
        </div>

        <Switch checked={p.enabled} onCheckedChange={(v) => toggleProvider(providerId, v)} />
      </div>
    );
  };

  if (isAdmin === null) {
    return (
      <LivingLayout>
        <div className="p-8">Loading…</div>
      </LivingLayout>
    );
  }

  if (!isAdmin) {
    return (
      <LivingLayout>
        <div className="p-8">Admin access required.</div>
      </LivingLayout>
    );
  }

  if (!settings) {
    return (
      <LivingLayout>
        <div className="p-8">Loading settings…</div>
      </LivingLayout>
    );
  }

  return (
    <LivingLayout>
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-heading font-bold">AI Control Center</h1>
            <p className="text-xs text-muted-foreground">
              Text AI, image AI, provider priority, health, and generated content review.
            </p>
          </div>

          <Button size="sm" variant="outline" onClick={refresh} disabled={busy} className="ml-auto gap-1.5">
            <RefreshCcw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Link to="/admin/videos" className="text-xs text-muted-foreground underline">
            Admin · Videos
          </Link>
        </div>

        <Tabs defaultValue="controls">
          <TabsList className="w-full overflow-x-auto h-auto flex flex-wrap justify-start">
            <TabsTrigger value="controls">Controls</TabsTrigger>
            <TabsTrigger value="text-providers">Text Providers</TabsTrigger>
            <TabsTrigger value="image-providers">Image Providers</TabsTrigger>
            <TabsTrigger value="summaries">Summaries ({summaries.length})</TabsTrigger>
            <TabsTrigger value="questions">Questions ({questions.length})</TabsTrigger>
            <TabsTrigger value="stats">Stats</TabsTrigger>
          </TabsList>

          <TabsContent value="controls" className="space-y-4">
            <AiServiceHealth />

            <Card>
              <CardHeader>
                <CardTitle>AI Mode</CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Current effective mode is computed from health + budget when set to <strong>auto</strong>. Override
                  here to force a mode for the whole app.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["auto", "full", "limited", "no_ai"] as const).map((m) => (
                    <Button
                      key={m}
                      size="sm"
                      variant={settings.ai_mode === m ? "default" : "outline"}
                      onClick={() => updateSettings({ ai_mode: m })}
                    >
                      {m === "no_ai" ? "No-AI" : m.charAt(0).toUpperCase() + m.slice(1)}
                    </Button>
                  ))}
                </div>

                <label className="text-xs space-y-1 block pt-2">
                  <div>Daily global AI calls limit</div>
                  <Input
                    type="number"
                    value={settings.daily_global_ai_calls_limit}
                    onChange={(e) => updateSettings({ daily_global_ai_calls_limit: Number(e.target.value) })}
                  />
                </label>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Global toggles</CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                {[
                  ["ai_enabled", "AI enabled (global kill switch)"],
                  ["lovable_ai_fallback_enabled", "Allow Lovable AI as last-resort fallback"],
                  ["summary_generation_enabled", "Summary generation"],
                  ["question_generation_enabled", "Question generation (admin-only)"],
                  ["auto_summary_generation_enabled", "Auto-generate summaries on demand"],
                  ["auto_question_generation_enabled", "Auto-generate questions"],
                  ["scanner_enabled", "Scanner (OCR.space first)"],
                  ["vision_ai_enabled", "Vision AI fallback when OCR fails"],
                ].map(([k, label]) => (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <span className="text-sm">{label}</span>
                    <Switch checked={(settings as any)[k]} onCheckedChange={(v) => updateSettings({ [k]: v } as any)} />
                  </div>
                ))}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                  {(["free_daily_text_limit", "teacher_daily_text_limit", "admin_daily_text_limit"] as const).map(
                    (k) => (
                      <label key={k} className="text-xs space-y-1">
                        <div className="capitalize">{k.replace(/_/g, " ")}</div>
                        <Input
                          type="number"
                          value={(settings as any)[k]}
                          onChange={(e) => updateSettings({ [k]: Number(e.target.value) } as any)}
                        />
                      </label>
                    ),
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Type className="h-4 w-4" />
                    Text provider priority
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-1">
                  {textPriority.map((p, i) => (
                    <div key={p} className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <span className="font-mono">
                          {i + 1}. {p}
                        </span>
                        <div className="text-[10px] text-muted-foreground truncate">{providerLabel(p)}</div>
                      </div>

                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => moveTextProvider(i, -1)}>
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => moveTextProvider(i, 1)}>
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4" />
                    Image provider priority
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-1">
                  {imagePriority.map((p, i) => (
                    <div key={p} className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <span className="font-mono">
                          {i + 1}. {p}
                        </span>
                        <div className="text-[10px] text-muted-foreground truncate">{providerLabel(p)}</div>
                      </div>

                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => moveImageProvider(i, -1)}>
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => moveImageProvider(i, 1)}>
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Provider database sync</CardTitle>
              </CardHeader>

              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  This creates missing provider rows in <code>ai_provider_status</code> so all providers appear in
                  health controls.
                </p>

                <Button size="sm" variant="outline" onClick={syncProviderRows}>
                  Sync provider rows
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="text-providers">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Type className="h-4 w-4" />
                  Text provider health
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-2">
                {textPriority.map((p) => renderProviderStatus(p, "text"))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="image-providers">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4" />
                  AI image provider health
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground pb-2">
                  These are used by <code>callImageWithFallback()</code> for real AI-generated diagrams.
                </p>

                {imagePriority.map((p) => renderProviderStatus(p, "image"))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="summaries">
            <div className="space-y-2">
              {summaries.map((s) => (
                <Card key={s.id}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm">{s.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {s.subject} · {s.topic} · {s.subtopic}
                        </div>
                      </div>

                      <Badge variant={s.status === "approved" ? "default" : "secondary"}>{s.status}</Badge>
                    </div>

                    <div className="text-xs text-muted-foreground line-clamp-2">{s.short_summary}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {s.generated_by_provider} · {s.generated_by_model}
                    </div>

                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" onClick={() => setStatus("zscribe_summaries", s.id, "approved")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setStatus("zscribe_summaries", s.id, "needs_review")}
                      >
                        Needs review
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setStatus("zscribe_summaries", s.id, "draft")}>
                        Reject
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}

              {!summaries.length && (
                <div className="text-sm text-muted-foreground p-4">No generated summaries yet.</div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="questions">
            <div className="space-y-2">
              {questions.map((q) => (
                <Card key={q.id}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-muted-foreground">
                        {q.subject} · {q.topic} · {q.subtopic} · {q.difficulty} · {q.marks}m
                      </div>

                      <Badge variant={q.status === "approved" ? "default" : "secondary"}>{q.status}</Badge>
                    </div>

                    <div className="text-sm line-clamp-3">{q.question_text}</div>

                    {q.visual_image_url && (
                      <div className="text-[10px] text-primary truncate">AI image: {q.visual_image_url}</div>
                    )}

                    {q.model_answer && (
                      <div className="text-xs text-muted-foreground line-clamp-2">
                        <strong>Answer:</strong> {q.model_answer}
                      </div>
                    )}

                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" onClick={() => setStatus("zscribe_questions", q.id, "approved")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setStatus("zscribe_questions", q.id, "needs_review")}
                      >
                        Needs review
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setStatus("zscribe_questions", q.id, "draft")}>
                        Reject
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}

              {!questions.length && (
                <div className="text-sm text-muted-foreground p-4">No generated questions yet.</div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="stats">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  Usage last 7 days
                </CardTitle>
              </CardHeader>

              <CardContent>
                {usage.length === 0 && <div className="text-sm text-muted-foreground">No AI calls yet.</div>}

                {usage.map((u) => (
                  <div key={u.provider} className="flex justify-between border-b py-2 text-sm">
                    <span className="font-mono">{u.provider}</span>
                    <span>{u.n}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </LivingLayout>
  );
};

export default AdminAI;
