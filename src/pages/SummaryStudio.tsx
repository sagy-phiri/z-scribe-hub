import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import InteractiveSummary from "@/components/InteractiveSummary";
import { subjects as SUBJECTS_DATA } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Sparkles, RefreshCcw, Save, Eye, CheckCircle2, Shield, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import { loadUnifiedChapter } from "@/lib/syllabusChapters";
import { buildLocalSummary } from "@/lib/localSummaryEngine";
import SummaryCoverage from "@/components/SummaryCoverage";
import SummaryLiveMonitor from "@/components/SummaryLiveMonitor";

type SectionKey =
  | "hook" | "big_idea" | "simple_explanation" | "key_definitions"
  | "formulas" | "pros_cons" | "real_life_uses" | "career_connections"
  | "exam_keywords" | "say_this_not_that" | "common_mistakes" | "memory_tricks"
  | "active_recall" | "mini_practice" | "quick_recap"
  | "exam_tips" | "quick_revision_checklist" | "listen_script" | "custom_sections";

const SECTION_LABELS: Record<SectionKey, string> = {
  hook: "Hook", big_idea: "Big Idea", simple_explanation: "Simple Explanation",
  key_definitions: "Key Definitions", formulas: "Formulas",
  pros_cons: "Pros & Cons", real_life_uses: "Real-Life Uses",
  career_connections: "Career Connections", exam_keywords: "Exam Keywords",
  say_this_not_that: "Say This, Not That", common_mistakes: "Common Traps",
  memory_tricks: "Memory Tricks", active_recall: "Active Recall",
  mini_practice: "Mini Practice", quick_recap: "Quick Recap",
  exam_tips: "Exam Tips", quick_revision_checklist: "Revision Checklist",
  listen_script: "Listen Script", custom_sections: "Custom Sections",
};

const SummaryStudio = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [subjectKey, setSubjectKey] = useState<string>("biology");
  const [topicId, setTopicId] = useState<string>("");
  const [subtopic, setSubtopic] = useState<string>("");
  const [summary, setSummary] = useState<any | null>(null);
  const [visuals, setVisuals] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [regenSection, setRegenSection] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [allSummaries, setAllSummaries] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const isOwner = user.email?.toLowerCase().trim() === "saggyphiri@outlook.com";
      const { data: r } = await supabase.from("user_roles").select("role").eq("user_id", user.id)
        .in("role", ["admin", "super_admin", "content_editor", "summary_editor"]).limit(1);
      setIsAdmin(isOwner || (r ?? []).length > 0);
    })();
  }, [user]);

  const subject = SUBJECTS_DATA[subjectKey];
  const subjectName = subject?.name || "";
  const topic = subject?.topics.find((t) => t.id === topicId);
  const topicName = topic?.name || "";

  useEffect(() => { setTopicId(""); setSubtopic(""); setSummary(null); }, [subjectKey]);
  useEffect(() => { setSubtopic(""); setSummary(null); }, [topicId]);

  // Load existing summary + visuals when selection complete
  useEffect(() => {
    if (!subjectName || !topicName || !subtopic) return;
    (async () => {
      const [{ data: s }, { data: v }] = await Promise.all([
        supabase.from("zscribe_summaries").select("*")
          .eq("subject", subjectName).eq("topic", topicName).eq("subtopic", subtopic).maybeSingle(),
        supabase.from("zscribe_visuals").select("*")
          .eq("subject", subjectName).eq("topic", topicName).eq("subtopic", subtopic).order("sort_order"),
      ]);
      setSummary(s || null);
      setVisuals(v || []);
    })();
  }, [subjectName, topicName, subtopic]);

  // Load all summaries for browse panel
  const refreshList = async () => {
    let q = supabase.from("zscribe_summaries").select("id,subject,topic,subtopic,status,updated_at").order("updated_at", { ascending: false }).limit(200);
    if (filter !== "all") q = q.eq("status", filter);
    const { data } = await q;
    setAllSummaries(data || []);
  };
  useEffect(() => { if (isAdmin) refreshList(); }, [isAdmin, filter]);

  const generateFull = async () => {
    if (!subjectName || !topicName || !subtopic) return toast.error("Pick subject, topic, and subtopic first");
    setBusy(true);
    const chapter = await loadUnifiedChapter(subjectKey, topicId, subtopic).catch(() => null);
    const localSummary = chapter ? buildLocalSummary(chapter) : null;
    if (!localSummary) {
      setBusy(false);
      return toast.error("No syllabus content points are available for this chapter");
    }
    const { data, error } = await supabase.from("zscribe_summaries").upsert({
      subject: subjectName,
      topic: topicName,
      subtopic,
      short_summary: (localSummary as any).short_summary ?? (localSummary as any).big_idea ?? "",
      ...localSummary,
      status: "needs_review",
      updated_at: new Date().toISOString(),
    } as any, { onConflict: "subject,topic,subtopic" }).select().maybeSingle();

    setBusy(false);
    if (error) return toast.error(error.message || "Generation failed");
    setSummary(data);
    toast.success("Summary generated");
    refreshList();
  };

  const regenerate = async (section: SectionKey) => {
    if (!summary) return toast.error("Generate the full summary first");
    setRegenSection(section);
    const chapter = await loadUnifiedChapter(subjectKey, topicId, subtopic).catch(() => null);
    const localSummary = chapter ? buildLocalSummary(chapter) : null;
    if (!localSummary || !(section in localSummary)) {
      setRegenSection(null);
      return toast.error("This local section cannot be regenerated from the syllabus data");
    }
    const { data, error } = await supabase.from("zscribe_summaries")
      .update({ [section]: (localSummary as any)[section], generated_by_provider: "local", generated_by_model: "syllabus-parser", status: "needs_review", updated_at: new Date().toISOString() } as any)
      .eq("id", summary.id).select().maybeSingle();
    setRegenSection(null);
    if (error) return toast.error(error.message || "Regenerate failed");
    setSummary(data);
    toast.success(`Regenerated ${SECTION_LABELS[section]}`);
  };

  const saveField = async (patch: Record<string, any>) => {
    if (!summary?.id) return;
    const { data, error } = await supabase.from("zscribe_summaries").update({ ...patch, status: summary.status === "published" ? "published" : "needs_review" }).eq("id", summary.id).select().maybeSingle();
    if (error) return toast.error(error.message);
    setSummary(data);
    toast.success("Saved");
  };

  const setStatus = async (status: string) => {
    if (!summary?.id) return;
    const { data, error } = await supabase.from("zscribe_summaries").update({ status, approved_by: status === "approved" || status === "published" ? user!.id : null }).eq("id", summary.id).select().maybeSingle();
    if (error) return toast.error(error.message);
    setSummary(data);
    toast.success(`Status: ${status}`);
    refreshList();
  };

  // Visuals
  const addVisual = async () => {
    if (!summary?.id) return toast.error("Save the summary first");
    const { data, error } = await supabase.from("zscribe_visuals").insert({
      summary_id: summary.id, subject: subjectName, topic: topicName, subtopic,
      visual_type: "svg_diagram", title: "New diagram", svg_code: `<svg viewBox="0 0 200 100"><rect width="200" height="100" fill="hsl(var(--primary))" opacity="0.1"/><text x="100" y="55" text-anchor="middle" fill="currentColor" font-size="14">Edit me</text></svg>`,
      status: "draft",
    }).select().single();
    if (error) return toast.error(error.message);
    setVisuals([...visuals, data]);
  };
  const updateVisual = async (id: string, patch: any) => {
    const { data, error } = await supabase.from("zscribe_visuals").update(patch).eq("id", id).select().single();
    if (error) return toast.error(error.message);
    setVisuals(visuals.map((v) => (v.id === id ? data : v)));
  };
  const deleteVisual = async (id: string) => {
    if (!confirm("Delete this visual?")) return;
    const { error } = await supabase.from("zscribe_visuals").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setVisuals(visuals.filter((v) => v.id !== id));
  };

  if (isAdmin === null) {
    return <LivingLayout><div className="p-8 text-center text-muted-foreground">Loading…</div></LivingLayout>;
  }
  if (!isAdmin) {
    return (
      <LivingLayout>
        <div className="max-w-md mx-auto mt-12 text-center space-y-3 p-6">
          <Shield className="h-12 w-12 text-destructive mx-auto" />
          <h2 className="font-heading text-xl font-bold">Admin only</h2>
          <p className="text-sm text-muted-foreground">Summary Studio is restricted to administrators.</p>
          <Link to="/dashboard"><Button>Back to dashboard</Button></Link>
        </div>
      </LivingLayout>
    );
  }

  return (
    <LivingLayout>
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        <header className="flex items-center gap-3 flex-wrap">
          <div className="bg-primary/15 rounded-xl p-2.5"><Sparkles className="h-5 w-5 text-primary" /></div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-heading font-bold">Summary Studio</h1>
            <p className="text-xs text-muted-foreground">Generate, edit, approve, and publish interactive Z-Scribe summaries.</p>
          </div>
          <Link to="/admin/ai"><Button variant="outline" size="sm">Admin AI</Button></Link>
        </header>

        <SummaryLiveMonitor />
        <SummaryCoverage selectedKey={subjectKey} />


        {/* Selector */}
        <Card>
          <CardContent className="pt-4 grid sm:grid-cols-3 gap-2">
            <Select value={subjectKey} onValueChange={setSubjectKey}>
              <SelectTrigger><SelectValue placeholder="Subject" /></SelectTrigger>
              <SelectContent>
                 {Object.entries(SUBJECTS_DATA).map(([key, item]) => (
                   <SelectItem key={key} value={key}>{item.icon} {item.name}</SelectItem>
                 ))}
              </SelectContent>
            </Select>
            <Select value={topicId} onValueChange={setTopicId} disabled={!subject}>
              <SelectTrigger><SelectValue placeholder="Topic" /></SelectTrigger>
              <SelectContent>
                {subject?.topics.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={subtopic} onValueChange={setSubtopic} disabled={!topic}>
              <SelectTrigger><SelectValue placeholder="Subtopic" /></SelectTrigger>
              <SelectContent>
                {topic?.subtopics.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {/* Actions */}
        {subtopic && (
          <div className="flex flex-wrap gap-2 items-center">
            <Button onClick={generateFull} disabled={busy} className="gap-1.5">
              {busy ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {summary ? "Regenerate full" : "Generate full interactive summary"}
            </Button>
            {summary && (
              <>
                <Button variant="outline" size="sm" onClick={() => setShowPreview(true)} className="gap-1.5">
                  <Eye className="h-4 w-4" /> Preview as student
                </Button>
                <Badge variant={summary.status === "published" ? "default" : summary.status === "approved" ? "secondary" : "outline"}>
                  {summary.status}
                </Badge>
                <div className="ml-auto flex gap-1.5">
                  {summary.status !== "approved" && summary.status !== "published" && (
                    <Button size="sm" variant="outline" onClick={() => setStatus("approved")} className="gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</Button>
                  )}
                  {summary.status !== "published" && (
                    <Button size="sm" onClick={() => setStatus("published")}>Publish</Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Editor */}
        {summary && (
          <Tabs defaultValue="content">
            <TabsList className="w-full overflow-x-auto justify-start">
              <TabsTrigger value="content">Sections</TabsTrigger>
              <TabsTrigger value="visuals">Visuals ({visuals.length})</TabsTrigger>
              <TabsTrigger value="listen">Listen script</TabsTrigger>
              <TabsTrigger value="json">JSON</TabsTrigger>
            </TabsList>

            <TabsContent value="content" className="space-y-3 pt-3">
              <FieldText label="Title" value={summary.title || ""} onSave={(v) => saveField({ title: v })} />
              <FieldRegen label="Hook" sectionKey="hook" busy={regenSection === "hook"} onRegen={() => regenerate("hook")}>
                <FieldText value={summary.hook || ""} onSave={(v) => saveField({ hook: v })} textarea />
              </FieldRegen>
              <FieldRegen label="Big Idea" sectionKey="big_idea" busy={regenSection === "big_idea"} onRegen={() => regenerate("big_idea")}>
                <FieldText value={summary.big_idea || ""} onSave={(v) => saveField({ big_idea: v })} textarea />
              </FieldRegen>
              <FieldRegen label="Simple Explanation (JSON array)" sectionKey="simple_explanation" busy={regenSection === "simple_explanation"} onRegen={() => regenerate("simple_explanation")}>
                <JsonField value={summary.simple_explanation} onSave={(v) => saveField({ simple_explanation: v })} />
              </FieldRegen>
              <FieldRegen label="Key Definitions" sectionKey="key_definitions" busy={regenSection === "key_definitions"} onRegen={() => regenerate("key_definitions")}>
                <JsonField value={summary.key_definitions} onSave={(v) => saveField({ key_definitions: v })} />
              </FieldRegen>
              <FieldRegen label="Formulas (textbook-style)" sectionKey="formulas" busy={regenSection === "formulas"} onRegen={() => regenerate("formulas")}>
                <JsonField value={summary.formulas} onSave={(v) => saveField({ formulas: v })} />
                <p className="text-[10px] text-muted-foreground mt-1">Array of objects: {`{ formula_name, formula, symbols_explained:[{symbol,meaning,unit}], units, when_to_use, worked_example:{question,steps,answer}, common_mistake, exam_tip }`}. Leave [] when not needed.</p>
              </FieldRegen>
              <FieldRegen label="Pros & Cons (toggle on for comparison subtopics)" sectionKey="pros_cons" busy={regenSection === "pros_cons"} onRegen={() => regenerate("pros_cons")}>
                <ProsConsEditor value={summary.pros_cons} onSave={(v) => saveField({ pros_cons: v })} />
              </FieldRegen>
              <FieldRegen label="Real-Life Uses" sectionKey="real_life_uses" busy={regenSection === "real_life_uses"} onRegen={() => regenerate("real_life_uses")}>
                <JsonField value={summary.real_life_uses} onSave={(v) => saveField({ real_life_uses: v })} />
              </FieldRegen>
              <FieldRegen label="Career Connections" sectionKey="career_connections" busy={regenSection === "career_connections"} onRegen={() => regenerate("career_connections")}>
                <JsonField value={summary.career_connections} onSave={(v) => saveField({ career_connections: v })} />
              </FieldRegen>
              <FieldRegen label="Exam Keywords (array of strings)" sectionKey="exam_keywords" busy={regenSection === "exam_keywords"} onRegen={() => regenerate("exam_keywords")}>
                <JsonField value={summary.exam_keywords} onSave={(v) => saveField({ exam_keywords: v })} />
              </FieldRegen>
              <FieldRegen label="Say This, Not That" sectionKey="say_this_not_that" busy={regenSection === "say_this_not_that"} onRegen={() => regenerate("say_this_not_that")}>
                <JsonField value={summary.say_this_not_that} onSave={(v) => saveField({ say_this_not_that: v })} />
              </FieldRegen>
              <FieldRegen label="Common Traps" sectionKey="common_mistakes" busy={regenSection === "common_mistakes"} onRegen={() => regenerate("common_mistakes")}>
                <JsonField value={summary.common_mistakes} onSave={(v) => saveField({ common_mistakes: v })} />
              </FieldRegen>
              <FieldRegen label="Memory Tricks" sectionKey="memory_tricks" busy={regenSection === "memory_tricks"} onRegen={() => regenerate("memory_tricks")}>
                <JsonField value={summary.memory_tricks} onSave={(v) => saveField({ memory_tricks: v })} />
              </FieldRegen>
              <FieldRegen label="Active Recall" sectionKey="active_recall" busy={regenSection === "active_recall"} onRegen={() => regenerate("active_recall")}>
                <JsonField value={summary.active_recall} onSave={(v) => saveField({ active_recall: v })} />
              </FieldRegen>
              <FieldRegen label="Mini Practice" sectionKey="mini_practice" busy={regenSection === "mini_practice"} onRegen={() => regenerate("mini_practice")}>
                <JsonField value={summary.mini_practice} onSave={(v) => saveField({ mini_practice: v })} />
              </FieldRegen>
              <FieldRegen label="Quick Recap" sectionKey="quick_recap" busy={regenSection === "quick_recap"} onRegen={() => regenerate("quick_recap")}>
                <JsonField value={summary.quick_recap} onSave={(v) => saveField({ quick_recap: v })} />
              </FieldRegen>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Custom Sections</CardTitle>
                </CardHeader>
                <CardContent>
                  <CustomSectionsEditor value={summary.custom_sections} onSave={(v) => saveField({ custom_sections: v })} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="visuals" className="space-y-3 pt-3">
              <Button onClick={addVisual} size="sm" className="gap-1.5"><Plus className="h-4 w-4" /> Add visual</Button>
              {visuals.length === 0 && <p className="text-sm text-muted-foreground">No visuals yet. Add an SVG diagram, animation, or image.</p>}
              {visuals.map((v) => (
                <Card key={v.id}>
                  <CardContent className="pt-4 space-y-2">
                    <div className="flex gap-2 items-center flex-wrap">
                      <Input value={v.title} onChange={(e) => setVisuals(visuals.map(x => x.id === v.id ? { ...x, title: e.target.value } : x))} className="flex-1 min-w-[120px]" />
                      <Select value={v.visual_type} onValueChange={(val) => updateVisual(v.id, { visual_type: val })}>
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="svg_diagram">SVG diagram</SelectItem>
                          <SelectItem value="css_animation">CSS animation</SelectItem>
                          <SelectItem value="flowchart">Flowchart</SelectItem>
                          <SelectItem value="comparison_table">Comparison</SelectItem>
                          <SelectItem value="image_upload">Image</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={v.status} onValueChange={(val) => updateVisual(v.id, { status: val })}>
                        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="needs_review">Review</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="published">Published</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button size="icon" variant="destructive" onClick={() => deleteVisual(v.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <Textarea
                      value={v.svg_code || ""}
                      onChange={(e) => setVisuals(visuals.map(x => x.id === v.id ? { ...x, svg_code: e.target.value } : x))}
                      placeholder="<svg viewBox=…>…</svg>"
                      className="font-mono text-xs min-h-[120px]"
                    />
                    <Input
                      value={v.image_url || ""}
                      onChange={(e) => setVisuals(visuals.map(x => x.id === v.id ? { ...x, image_url: e.target.value } : x))}
                      placeholder="Or image URL"
                    />
                    <Textarea
                      value={v.description || ""}
                      onChange={(e) => setVisuals(visuals.map(x => x.id === v.id ? { ...x, description: e.target.value } : x))}
                      placeholder="Caption / description"
                    />
                    <div className="flex gap-2 items-center">
                      <Button size="sm" onClick={() => updateVisual(v.id, { title: v.title, svg_code: v.svg_code, image_url: v.image_url, description: v.description })} className="gap-1.5">
                        <Save className="h-3.5 w-3.5" /> Save
                      </Button>
                      <div className="ml-auto rounded-lg border border-border bg-card p-2 max-w-[140px]" dangerouslySetInnerHTML={{ __html: v.svg_code || "" }} />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="listen" className="space-y-3 pt-3">
              <p className="text-xs text-muted-foreground">Clean natural narration for text-to-speech. No markdown, no UI labels.</p>
              <Textarea
                value={summary.listen_script || ""}
                onChange={(e) => setSummary({ ...summary, listen_script: e.target.value })}
                className="min-h-[260px]"
              />
              <div className="flex gap-2">
                <Button onClick={() => saveField({ listen_script: summary.listen_script })} className="gap-1.5"><Save className="h-4 w-4" /> Save</Button>
                <Button variant="outline" onClick={() => regenerate("listen_script")} disabled={regenSection === "listen_script"} className="gap-1.5">
                  <RefreshCcw className={`h-4 w-4 ${regenSection === "listen_script" ? "animate-spin" : ""}`} /> Regenerate
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="json" className="pt-3">
              <pre className="bg-card border border-border rounded-xl p-3 text-[11px] overflow-x-auto">{JSON.stringify(summary, null, 2)}</pre>
            </TabsContent>
          </Tabs>
        )}

        {/* Browse */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>All summaries</span>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-40 h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="needs_review">Needs review</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                </SelectContent>
              </Select>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 max-h-96 overflow-y-auto">
            {allSummaries.map((s) => (
              <button key={s.id}
                onClick={() => {
                  const subjEntry = Object.entries(SUBJECTS_DATA).find(([_, sv]) => sv.name === s.subject);
                  if (!subjEntry) return;
                  const topicEntry = subjEntry[1].topics.find((t) => t.name === s.topic);
                  if (!topicEntry) return;
                  setSubjectKey(subjEntry[0]); setTopicId(topicEntry.id); setSubtopic(s.subtopic);
                }}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-secondary flex items-center justify-between text-xs">
                <span className="truncate">{s.subject} · {s.topic} · <strong>{s.subtopic}</strong></span>
                <Badge variant="outline" className="text-[10px] ml-2 shrink-0">{s.status}</Badge>
              </button>
            ))}
            {allSummaries.length === 0 && <p className="text-xs text-muted-foreground p-2">No summaries match this filter.</p>}
          </CardContent>
        </Card>
      </div>

      {showPreview && subtopic && (
        <InteractiveSummary
          subject={subjectName} topic={topicName} chapterName={subtopic}
          subjectKey={subjectKey} topicId={topicId}
          onClose={() => setShowPreview(false)}
          onPractice={() => setShowPreview(false)}
        />
      )}
    </LivingLayout>
  );
};

const FieldRegen = ({ label, sectionKey, busy, onRegen, children }: any) => (
  <Card>
    <CardHeader className="pb-2">
      <CardTitle className="text-sm flex items-center justify-between">
        <span>{label}</span>
        <Button size="sm" variant="ghost" onClick={onRegen} disabled={busy} className="h-7 gap-1.5 text-[11px]">
          <RefreshCcw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Regenerate
        </Button>
      </CardTitle>
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

const FieldText = ({ value, onSave, label, textarea }: { value: string; onSave: (v: string) => void; label?: string; textarea?: boolean }) => {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <div className="space-y-2">
      {label && <p className="text-xs font-semibold text-muted-foreground">{label}</p>}
      {textarea ? (
        <Textarea value={v} onChange={(e) => setV(e.target.value)} className="min-h-[80px]" />
      ) : (
        <Input value={v} onChange={(e) => setV(e.target.value)} />
      )}
      <Button size="sm" onClick={() => onSave(v)} className="h-7 gap-1.5 text-[11px]"><Save className="h-3.5 w-3.5" /> Save</Button>
    </div>
  );
};

const JsonField = ({ value, onSave }: { value: any; onSave: (v: any) => void }) => {
  const [text, setText] = useState(() => JSON.stringify(value ?? [], null, 2));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setText(JSON.stringify(value ?? [], null, 2)); setErr(null); }, [value]);
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-[11px] min-h-[140px]" />
      {err && <p className="text-[11px] text-destructive">{err}</p>}
      <Button size="sm" className="h-7 gap-1.5 text-[11px]" onClick={() => {
        try { const parsed = JSON.parse(text); setErr(null); onSave(parsed); }
        catch (e: any) { setErr(e.message); }
      }}><Save className="h-3.5 w-3.5" /> Save</Button>
    </div>
  );
};

const ProsConsEditor = ({ value, onSave }: { value: any; onSave: (v: any) => void }) => {
  const initial = value && typeof value === "object" ? value : { enabled: false, pros: [], cons: [] };
  const [enabled, setEnabled] = useState<boolean>(!!initial.enabled);
  const [prosText, setProsText] = useState<string>((initial.pros || []).join("\n"));
  const [consText, setConsText] = useState<string>((initial.cons || []).join("\n"));
  useEffect(() => {
    setEnabled(!!initial.enabled);
    setProsText((initial.pros || []).join("\n"));
    setConsText((initial.cons || []).join("\n"));
  }, [value]);
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Show this section to students
      </label>
      <div className="grid sm:grid-cols-2 gap-2">
        <div>
          <p className="text-[11px] font-semibold text-stat-green mb-1">Pros (one per line)</p>
          <Textarea value={prosText} onChange={(e) => setProsText(e.target.value)} className="min-h-[120px] text-xs" />
        </div>
        <div>
          <p className="text-[11px] font-semibold text-destructive mb-1">Cons (one per line)</p>
          <Textarea value={consText} onChange={(e) => setConsText(e.target.value)} className="min-h-[120px] text-xs" />
        </div>
      </div>
      <Button size="sm" className="h-7 gap-1.5 text-[11px]" onClick={() => onSave({
        enabled,
        pros: prosText.split("\n").map((s) => s.trim()).filter(Boolean),
        cons: consText.split("\n").map((s) => s.trim()).filter(Boolean),
      })}><Save className="h-3.5 w-3.5" /> Save</Button>
    </div>
  );
};

const CustomSectionsEditor = ({ value, onSave }: { value: any; onSave: (v: any) => void }) => {
  const [items, setItems] = useState<any[]>(Array.isArray(value) ? value : []);
  useEffect(() => { setItems(Array.isArray(value) ? value : []); }, [value]);
  const update = (i: number, patch: any) => setItems(items.map((x, idx) => idx === i ? { ...x, ...patch } : x));
  return (
    <div className="space-y-2">
      {items.map((sec, i) => (
        <div key={sec.id || i} className="rounded-xl border border-border p-3 space-y-2 bg-card/40">
          <div className="flex items-center gap-2">
            <Input value={sec.title || ""} onChange={(e) => update(i, { title: e.target.value })} placeholder="Section title" className="text-sm" />
            <label className="flex items-center gap-1 text-[11px] whitespace-nowrap">
              <input type="checkbox" checked={sec.is_empty ? false : sec.enabled !== false} onChange={(e) => update(i, { enabled: e.target.checked })} />
              Show
            </label>
            <Button size="icon" variant="destructive" onClick={() => setItems(items.filter((_, idx) => idx !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
          <Textarea value={sec.content || ""} onChange={(e) => update(i, { content: e.target.value, is_empty: !e.target.value.trim() })} placeholder={sec.placeholder || "Write your content..."} className="text-xs min-h-[80px]" />
        </div>
      ))}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="h-7 gap-1 text-[11px]" onClick={() => setItems([...items, {
          id: `custom_${Date.now()}`, title: "New section", content: "", placeholder: "Write here...", icon: "sparkles", order: items.length + 1, is_empty: true, enabled: true,
        }])}><Plus className="h-3.5 w-3.5" /> Add</Button>
        <Button size="sm" className="h-7 gap-1.5 text-[11px]" onClick={() => onSave(items)}><Save className="h-3.5 w-3.5" /> Save all</Button>
      </div>
    </div>
  );
};

export default SummaryStudio;
