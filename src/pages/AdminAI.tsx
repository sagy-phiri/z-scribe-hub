import { useEffect, useState } from "react";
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
import { ChevronUp, ChevronDown, Shield, Activity, CheckCircle2, XCircle } from "lucide-react";

type Settings = {
  ai_enabled: boolean;
  ai_mode: "auto" | "full" | "limited" | "no_ai";
  daily_global_ai_calls_limit: number;
  lovable_ai_fallback_enabled: boolean;
  default_provider_priority: string[];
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

const AdminAI = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [summaries, setSummaries] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [usage, setUsage] = useState<{ provider: string; n: number }[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: roleRow } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
      setIsAdmin(!!roleRow);
      if (!roleRow) return;
      await refresh();
    })();
  }, [user]);

  const refresh = async () => {
    const [{ data: s }, { data: p }, { data: sums }, { data: qs }, { data: u }] = await Promise.all([
      supabase.from("ai_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("ai_provider_status").select("*").order("provider"),
      supabase.from("zscribe_summaries").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("zscribe_questions").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("ai_usage").select("provider").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
    ]);
    if (s) setSettings(s as any);
    if (p) setProviders(p as any);
    setSummaries(sums || []);
    setQuestions(qs || []);
    const counts: Record<string, number> = {};
    (u || []).forEach((r: any) => { counts[r.provider] = (counts[r.provider] || 0) + 1; });
    setUsage(Object.entries(counts).map(([provider, n]) => ({ provider, n })).sort((a, b) => b.n - a.n));
  };

  const updateSettings = async (patch: Partial<Settings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    const { error } = await supabase.from("ai_settings").update(patch).eq("id", 1);
    if (error) { toast.error(error.message); refresh(); } else toast.success("Saved");
  };

  const moveProvider = (idx: number, dir: -1 | 1) => {
    if (!settings) return;
    const arr = [...settings.default_provider_priority];
    const j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[idx], arr[j]] = [arr[j], arr[idx]];
    updateSettings({ default_provider_priority: arr });
  };

  const toggleProvider = async (provider: string, enabled: boolean) => {
    setProviders((prev) => prev.map((p) => p.provider === provider ? { ...p, enabled } : p));
    const { error } = await supabase.from("ai_provider_status").update({ enabled }).eq("provider", provider);
    if (error) toast.error(error.message);
  };

  const setStatus = async (table: "zscribe_summaries" | "zscribe_questions", id: string, status: string) => {
    const { error } = await supabase.from(table).update({ status }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success(`Marked ${status}`); refresh(); }
  };

  if (isAdmin === null) return <LivingLayout><div className="p-8">Loading…</div></LivingLayout>;
  if (!isAdmin) return <LivingLayout><div className="p-8">Admin access required.</div></LivingLayout>;
  if (!settings) return <LivingLayout><div className="p-8">Loading settings…</div></LivingLayout>;

  return (
    <LivingLayout>
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-heading font-bold">AI Control Center</h1>
          <Link to="/admin/videos" className="ml-auto text-xs text-muted-foreground underline">Admin · Videos</Link>
        </div>

        <Tabs defaultValue="controls">
          <TabsList className="w-full overflow-x-auto">
            <TabsTrigger value="controls">Controls</TabsTrigger>
            <TabsTrigger value="providers">Providers</TabsTrigger>
            <TabsTrigger value="summaries">Summaries ({summaries.length})</TabsTrigger>
            <TabsTrigger value="questions">Questions ({questions.length})</TabsTrigger>
            <TabsTrigger value="stats">Stats</TabsTrigger>
          </TabsList>

          <TabsContent value="controls">
            <Card>
              <CardHeader><CardTitle>AI Mode</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Current effective mode is computed from health + budget when set to <strong>auto</strong>. Override here to force a mode for the whole app.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["auto","full","limited","no_ai"] as const).map((m) => (
                    <Button key={m} size="sm"
                      variant={settings.ai_mode === m ? "default" : "outline"}
                      onClick={() => updateSettings({ ai_mode: m })}>
                      {m === "no_ai" ? "No-AI" : m.charAt(0).toUpperCase() + m.slice(1)}
                    </Button>
                  ))}
                </div>
                <label className="text-xs space-y-1 block pt-2">
                  <div>Daily global AI calls limit</div>
                  <Input type="number" value={settings.daily_global_ai_calls_limit}
                    onChange={(e) => updateSettings({ daily_global_ai_calls_limit: Number(e.target.value) })} />
                </label>
              </CardContent>
            </Card>

            <Card className="mt-4">
              <CardHeader><CardTitle>Global toggles</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {[
                  ["ai_enabled", "AI enabled (global kill switch)"],
                  ["lovable_ai_fallback_enabled", "Allow Lovable AI as last-resort fallback"],
                  ["summary_generation_enabled", "Summary generation"],
                  ["question_generation_enabled", "Question generation (admin-only)"],
                  ["auto_summary_generation_enabled", "Auto-generate summaries on demand"],
                  ["auto_question_generation_enabled", "Auto-generate questions (off in pilot)"],
                  ["scanner_enabled", "Scanner (OCR.space first)"],
                  ["vision_ai_enabled", "Vision AI fallback when OCR fails"],
                ].map(([k, label]) => (
                  <div key={k} className="flex items-center justify-between">
                    <span className="text-sm">{label}</span>
                    <Switch checked={(settings as any)[k]} onCheckedChange={(v) => updateSettings({ [k]: v } as any)} />
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {(["free_daily_text_limit", "teacher_daily_text_limit", "admin_daily_text_limit"] as const).map((k) => (
                    <label key={k} className="text-xs space-y-1">
                      <div className="capitalize">{k.replace(/_/g, " ")}</div>
                      <Input type="number" value={(settings as any)[k]}
                        onChange={(e) => updateSettings({ [k]: Number(e.target.value) } as any)} />
                    </label>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="mt-4">
              <CardHeader><CardTitle>Provider priority</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {settings.default_provider_priority.map((p, i) => (
                  <div key={p} className="flex items-center justify-between bg-muted/40 rounded px-3 py-2 text-sm">
                    <span className="font-mono">{i + 1}. {p}</span>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => moveProvider(i, -1)}><ChevronUp className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => moveProvider(i, 1)}><ChevronDown className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="providers">
            <Card>
              <CardHeader><CardTitle>Provider health</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {providers.map((p) => (
                  <div key={p.provider} className="flex items-center justify-between border rounded px-3 py-2">
                    <div className="flex items-center gap-2">
                      {p.last_failure_at && (!p.last_success_at || new Date(p.last_failure_at) > new Date(p.last_success_at))
                        ? <XCircle className="h-4 w-4 text-destructive" />
                        : <CheckCircle2 className="h-4 w-4 text-primary" />}
                      <div>
                        <div className="font-mono text-sm">{p.provider}</div>
                        {p.last_error && <div className="text-[10px] text-muted-foreground truncate max-w-xs">{p.last_error}</div>}
                      </div>
                    </div>
                    <Switch checked={p.enabled} onCheckedChange={(v) => toggleProvider(p.provider, v)} />
                  </div>
                ))}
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
                        <div className="text-xs text-muted-foreground">{s.subject} · {s.topic} · {s.subtopic}</div>
                      </div>
                      <Badge variant={s.status === "approved" ? "default" : "secondary"}>{s.status}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground line-clamp-2">{s.short_summary}</div>
                    <div className="text-[10px] text-muted-foreground">{s.generated_by_provider} · {s.generated_by_model}</div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setStatus("zscribe_summaries", s.id, "approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => setStatus("zscribe_summaries", s.id, "needs_review")}>Needs review</Button>
                      <Button size="sm" variant="ghost" onClick={() => setStatus("zscribe_summaries", s.id, "draft")}>Reject</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {!summaries.length && <div className="text-sm text-muted-foreground p-4">No generated summaries yet.</div>}
            </div>
          </TabsContent>

          <TabsContent value="questions">
            <div className="space-y-2">
              {questions.map((q) => (
                <Card key={q.id}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-muted-foreground">{q.subject} · {q.topic} · {q.subtopic} · {q.difficulty} · {q.marks}m</div>
                      <Badge variant={q.status === "approved" ? "default" : "secondary"}>{q.status}</Badge>
                    </div>
                    <div className="text-sm">{q.question_text}</div>
                    {q.model_answer && <div className="text-xs text-muted-foreground"><strong>Answer:</strong> {q.model_answer}</div>}
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setStatus("zscribe_questions", q.id, "approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => setStatus("zscribe_questions", q.id, "needs_review")}>Needs review</Button>
                      <Button size="sm" variant="ghost" onClick={() => setStatus("zscribe_questions", q.id, "draft")}>Reject</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {!questions.length && <div className="text-sm text-muted-foreground p-4">No generated questions yet.</div>}
            </div>
          </TabsContent>

          <TabsContent value="stats">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4" /> Usage (last 7 days)</CardTitle></CardHeader>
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
