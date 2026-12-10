import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import LivingLayout from "@/components/LivingLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2, ShieldCheck, RefreshCw, ExternalLink, PlayCircle, X } from "lucide-react";
import { subjects } from "@/data/subjects";
import AutoVideoFinder from "@/components/AutoVideoFinder";
import { getYouTubeVideoId, getYoutubeEmbedUrl, getYoutubeVideoUrl } from "@/data/subtopicVideos";

type Video = {
  id: string;
  subject_key: string;
  topic_id: string;
  subtopic: string;
  title: string;
  youtube_id: string;
  label: string;
  source: string;
  sort_order: number;
  is_active: boolean;
  last_verified_at: string | null;
};

const LABELS = ["Quick explanation", "Exam focus", "Worked examples"];

const extractYoutubeId = (input: string) => getYouTubeVideoId(input) ?? "";
const youtubeEmbedUrl = getYoutubeEmbedUrl;
const youtubeWatchUrl = getYoutubeVideoUrl;

const empty = {
  subject_key: "",
  topic_id: "",
  subtopic: "",
  title: "",
  youtube_id: "",
  label: "Quick explanation",
  source: "",
  sort_order: 0,
};

const AdminVideos = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [filterSubject, setFilterSubject] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "broken">("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({ ...empty });
  const [customSubtopic, setCustomSubtopic] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    imported: number;
    updated: number;
    verified: number;
    failed: number;
    failures: { row: number; reason: string }[];
  } | null>(null);
  const [syncing, setSyncing] = useState(false);


  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      navigate("/auth");
      return;
    }

    (async () => {
      const isOwner = user.email?.toLowerCase().trim() === "saggyphiri@outlook.com";
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "super_admin", "content_editor", "visuals_editor"])
        .limit(1);

      setIsAdmin(isOwner || (data ?? []).length > 0);
    })();
  }, [user, authLoading, navigate]);

  const load = async () => {
    setLoading(true);

    setLoadError(false);
    try {
      const all: Video[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("subtopic_videos").select("*")
          .order("subject_key").order("topic_id").order("subtopic").order("sort_order").order("id")
          .range(offset, offset + 999);
        if (error) throw error;
        all.push(...(data ?? []) as Video[]);
        if ((data?.length ?? 0) < 1000) break;
      }
      setRows(all);
    } catch {
      setLoadError(true);
      toast.error("Videos could not load. Please retry; your saved videos are unchanged.");
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return rows.filter((v) => {
      if (filterSubject !== "all" && v.subject_key !== filterSubject) {
        return false;
      }

      if (filterStatus === "active" && !v.is_active) return false;
      if (filterStatus === "broken" && v.is_active) return false;

      if (q) {
        const blob = `${v.title} ${v.subtopic} ${v.source} ${v.label}`.toLowerCase();

        if (!blob.includes(q)) return false;
      }

      return true;
    });
  }, [rows, filterSubject, filterStatus, search]);

  const subjectKeys = Object.keys(subjects);

  const draftTopics = draft.subject_key
    ? (subjects[draft.subject_key]?.topics ?? []).map((t: any) => ({
        id: t.id,
        name: t.name,
      }))
    : [];

  const saveDraft = async () => {
    if (!draft.subject_key || !draft.topic_id || !draft.subtopic || !draft.title || !draft.youtube_id) {
      toast.error("Fill all required fields");
      return;
    }

    if (!extractYoutubeId(draft.youtube_id)) return toast.error("Enter a valid YouTube video link or 11-character ID.");
    setSaving(true);

    const payload = {
      ...draft,
      youtube_id: extractYoutubeId(draft.youtube_id),
    };

    const { error } = await supabase.from("subtopic_videos").insert(payload);

    setSaving(false);

    if (error) return toast.error(error.message);

    toast.success("Video added");
    setDraft({ ...empty });
    setCustomSubtopic(false);
    load();
  };

  const updateRow = async (id: string, patch: Partial<Video>) => {
    const { error } = await supabase.from("subtopic_videos").update(patch).eq("id", id);

    if (error) return toast.error(error.message);

    setRows((r) => r.map((v) => (v.id === id ? { ...v, ...patch } : v)));

    if (playingVideo?.id === id) {
      setPlayingVideo((prev) => (prev ? { ...prev, ...patch } : prev));
    }
  };

  const deleteRow = async (id: string) => {
    if (!confirm("Delete this video?")) return;

    const { error } = await supabase.from("subtopic_videos").delete().eq("id", id);

    if (error) return toast.error(error.message);

    setRows((r) => r.filter((v) => v.id !== id));

    if (playingVideo?.id === id) {
      setPlayingVideo(null);
    }

    toast.success("Deleted");
  };

  const syncChannels = async () => {
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-channel-videos", { body: {} });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Channel sync complete — ${data.saved || 0} videos added`);
      await load();
    } catch (error: any) {
      toast.error(error.message || "Couldn't sync channels. Check the YouTube API key.");
    } finally {
      setSyncing(false);
    }
  };

  const runVerification = async (ids?: string[]) => {
    setVerifying(true);

    try {
      const targets = ids ?? rows.map((row) => row.id);
      const totals = { checked: 0, ok: 0, broken: 0, retry: 0 };
      for (let i = 0; i < targets.length; i += 50) {
        const { data, error } = await supabase.functions.invoke("verify-videos", { body: { ids: targets.slice(i, i + 50) } });
        if (error || data?.error || !data) throw new Error(data?.error || "Link verification failed. Please retry.");
        for (const key of ["checked", "ok", "broken", "retry"] as const) totals[key] += Number(data[key]) || 0;
      }
      toast.success(`Checked ${totals.checked} — ${totals.ok} available, ${totals.broken} unavailable${totals.retry ? `, ${totals.retry} to retry` : ""}`);

      load();
    } catch (e: any) {
      toast.error(e.message ?? "Verification failed");
    } finally {
      setVerifying(false);
    }
  };

  // Normalise for matching subject/topic/subtopic names
  const normalizeKey = (v: string) =>
    (v || "")
      .toString()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[^a-z0-9]+/g, "");

  const resolveSubjectKey = (raw: string): string | null => {
    const n = normalizeKey(raw);
    return (
      Object.keys(subjects).find(
        (k) => normalizeKey(k) === n || normalizeKey(subjects[k].name) === n,
      ) ?? null
    );
  };

  const resolveTopicId = (subjectKey: string, raw: string): string => {
    const topics = subjects[subjectKey]?.topics ?? [];
    const n = normalizeKey(raw);
    const found = topics.find(
      (t: any) => normalizeKey(t.id) === n || normalizeKey(t.name) === n,
    );
    return found?.id ?? raw.trim();
  };

  // Split a CSV line respecting quoted fields
  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' ) {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (c === "," && !inQ) {
        out.push(cur); cur = "";
      } else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };

  const importCsv = async () => {
    if (!csvText.trim()) {
      toast.error("Paste CSV first");
      return;
    }
    setImporting(true);
    setImportResult(null);
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    // Skip header if present
    if (/^subject\s*,/i.test(lines[0])) lines.shift();

    let imported = 0, updated = 0, verified = 0, failed = 0;
    const failures: { row: number; reason: string }[] = [];

    for (let i = 0; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      // subject,topic,subtopic,title,youtube_url,label,source,sort_order
      if (cols.length < 7) {
        failed++; failures.push({ row: i + 1, reason: "Not enough columns" }); continue;
      }
      const [subjectRaw, topicRaw, subtopicRaw, title, url, label, source, sortRaw] = cols;
      const subjectKey = resolveSubjectKey(subjectRaw);
      if (!subjectKey) {
        failed++; failures.push({ row: i + 1, reason: `Unknown subject "${subjectRaw}"` }); continue;
      }
      const topicId = resolveTopicId(subjectKey, topicRaw);
      const yid = extractYoutubeId(url);
      if (!/^[\w-]{11}$/.test(yid)) {
        failed++; failures.push({ row: i + 1, reason: `Invalid YouTube ID/URL "${url}"` }); continue;
      }

      // Verify via oEmbed
      let isActive = true;
      try {
        const resp = await fetch(
          `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${yid}&format=json`,
        );
        if (resp.ok) verified++; else isActive = false;
      } catch { isActive = false; }

      const payload = {
        subject_key: subjectKey,
        topic_id: topicId,
        subtopic: subtopicRaw || "__ALL__",
        title,
        youtube_id: yid,
        label: label || "Quick explanation",
        source: source || "",
        sort_order: Number(sortRaw) || 0,
        is_active: isActive,
        last_verified_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("subtopic_videos")
        .upsert(payload, { onConflict: "youtube_id,subject_key,topic_id,subtopic" })
        .select("created_at,updated_at")
        .maybeSingle();

      if (error) {
        failed++; failures.push({ row: i + 1, reason: error.message });
      } else if (data && data.created_at === data.updated_at) {
        imported++;
      } else {
        updated++;
      }
    }

    setImporting(false);
    setImportResult({ imported, updated, verified, failed, failures });
    toast.success(`Imported ${imported}, updated ${updated}, verified ${verified}, failed ${failed}`);
    load();
  };

  if (authLoading || isAdmin === null) {
    return (
      <LivingLayout>
        <div className="py-12 text-center text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </div>
      </LivingLayout>
    );
  }

  if (!isAdmin) {
    return (
      <LivingLayout>
        <div className="rounded-3xl border border-border bg-card/70 p-6 text-center space-y-2">
          <ShieldCheck className="h-8 w-8 text-muted-foreground mx-auto" />
          <h2 className="text-lg font-heading font-bold">Admin only</h2>
          <p className="text-sm text-muted-foreground">Your account does not have the admin role yet.</p>
          {user && <p className="text-xs text-muted-foreground break-all">Your user id: {user.id}</p>}
        </div>
      </LivingLayout>
    );
  }

  return (
    <LivingLayout>
      <div className="space-y-6">
        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-2xl font-heading font-bold text-foreground">Manage Videos</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Add YouTube clips for any subtopic. Videos now play inside Z-Scribe instead of forcing students to leave
                the app.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void syncChannels()} disabled={syncing} variant="outline">
                {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Sync channels
              </Button>
              <Button onClick={() => runVerification()} disabled={verifying || loading || rows.length === 0} variant="outline">
                {verifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                Verify all links
              </Button>
            </div>
          </div>
        </div>

        <AutoVideoFinder onDone={load} />


        {playingVideo && (
          <div className="rounded-3xl border border-border bg-card/80 p-4 shadow-lg space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary">Now playing</Badge>
                  <Badge variant="outline">{playingVideo.label}</Badge>
                  {playingVideo.source && <Badge variant="outline">{playingVideo.source}</Badge>}
                </div>

                <h3 className="mt-2 text-lg font-heading font-bold truncate">{playingVideo.title}</h3>

                <p className="text-xs text-muted-foreground">
                  {subjects[playingVideo.subject_key]?.name ?? playingVideo.subject_key} • {playingVideo.topic_id} •{" "}
                  {playingVideo.subtopic}
                </p>
              </div>

              <Button size="icon" variant="ghost" onClick={() => setPlayingVideo(null)}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="aspect-video overflow-hidden rounded-2xl border bg-overlay">
              <iframe
                key={playingVideo.youtube_id}
                src={youtubeEmbedUrl(playingVideo.youtube_id)}
                title={playingVideo.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(youtubeWatchUrl(playingVideo.youtube_id), "_blank")}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Open on YouTube
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => runVerification([playingVideo.id])}
                disabled={verifying}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Verify this video
              </Button>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-border bg-card/70 p-5 space-y-3">
          <h3 className="font-heading font-bold flex items-center gap-2">
            <Plus className="h-4 w-4" /> Import CSV
          </h3>
          <p className="text-xs text-muted-foreground">
            Columns (with or without header):{" "}
            <code>subject,topic,subtopic,title,youtube_url,label,source,sort_order</code>. Use{" "}
            <code>__ALL__</code> as subtopic for topic-wide videos. Rows are upserted on
            youtube_id + subject + topic + subtopic and verified via YouTube oEmbed.
          </p>
          <Textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Biology,Enzymes,Lock & Key Hypothesis,GCSE Biology - What are Enzymes?,https://www.youtube.com/watch?v=gUncqL1ul8Q,Quick explanation,Cognito,2"
            className="font-mono text-xs min-h-[140px]"
          />
          <div className="flex items-center gap-2 flex-wrap">
            <Button onClick={importCsv} disabled={importing}>
              {importing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Import & verify
            </Button>
            {importResult && (
              <div className="text-xs text-muted-foreground">
                Imported {importResult.imported} · Updated {importResult.updated} · Verified{" "}
                {importResult.verified} · Failed {importResult.failed}
              </div>
            )}
          </div>
          {importResult && importResult.failures.length > 0 && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 space-y-1 max-h-40 overflow-auto">
              {importResult.failures.map((f) => (
                <p key={f.row} className="text-[11px] text-destructive">
                  Row {f.row}: {f.reason}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-border bg-card/70 p-5 space-y-3">
          <h3 className="font-heading font-bold flex items-center gap-2">
            <Plus className="h-4 w-4" /> Add video
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>Subject</Label>
              <Select
                value={draft.subject_key}
                onValueChange={(v) => { setDraft({ ...draft, subject_key: v, topic_id: "", subtopic: "" }); setCustomSubtopic(false); }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {subjectKeys.map((k) => (
                    <SelectItem key={k} value={k}>
                      {subjects[k].icon} {subjects[k].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Topic</Label>
              <Select
                value={draft.topic_id}
                onValueChange={(v) => { setDraft({ ...draft, topic_id: v, subtopic: "" }); setCustomSubtopic(false); }}
                disabled={!draft.subject_key}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select topic" />
                </SelectTrigger>
                <SelectContent>
                  {draftTopics.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Subtopic</Label>
              {(() => {
                const topic = draft.subject_key && draft.topic_id
                  ? subjects[draft.subject_key]?.topics.find((t: any) => t.id === draft.topic_id)
                  : null;
                const subs: string[] = topic?.subtopics ?? [];
                const isCustom = customSubtopic;
                return (
                  <>
                    <Select
                      value={customSubtopic ? "__custom__" : draft.subtopic}
                      onValueChange={(v) =>
                        { setCustomSubtopic(v === "__custom__"); setDraft({ ...draft, subtopic: v === "__custom__" ? "" : v }); }
                      }
                      disabled={!draft.topic_id}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={draft.topic_id ? "Select subtopic" : "Pick topic first"} />
                      </SelectTrigger>
                      <SelectContent>
                        {subs.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                        <SelectItem value="__custom__">Custom…</SelectItem>
                      </SelectContent>
                    </Select>
                    {isCustom && (
                      <Input
                        className="mt-2"
                        value={draft.subtopic}
                        onChange={(e) => setDraft({ ...draft, subtopic: e.target.value })}
                        placeholder="Custom subtopic name"
                      />
                    )}
                  </>
                );
              })()}
            </div>

            <div>
              <Label>Video title</Label>
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>

            <div>
              <Label>YouTube URL or ID</Label>
              <Input
                value={draft.youtube_id}
                onChange={(e) => setDraft({ ...draft, youtube_id: e.target.value })}
                placeholder="https://youtube.com/watch?v=... or 11-char id"
              />
            </div>

            <div>
              <Label>Label</Label>
              <Select value={draft.label} onValueChange={(v) => setDraft({ ...draft, label: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LABELS.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Source (e.g. Cognito)</Label>
              <Input value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
            </div>

            <div>
              <Label>Sort order</Label>
              <Input
                type="number"
                value={draft.sort_order}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    sort_order: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
          </div>

          <Button onClick={saveDraft} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Add video
          </Button>
        </div>

        <div className="rounded-3xl border border-border bg-card/70 p-5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input
              placeholder="Search title, subtopic, source..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <Select value={filterSubject} onValueChange={setFilterSubject}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All subjects</SelectItem>
                {subjectKeys.map((k) => (
                  <SelectItem key={k} value={k}>
                    {subjects[k].name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={(v: any) => setFilterStatus(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All ({rows.length})</SelectItem>
                <SelectItem value="active">Active ({rows.filter((r) => r.is_active).length})</SelectItem>
                <SelectItem value="broken">Broken ({rows.filter((r) => !r.is_active).length})</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {loadError && <div role="alert" className="text-sm text-destructive">Videos could not load. <Button variant="outline" onClick={load}>Retry</Button></div>}
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((v) => (
              <div
                key={v.id}
                className="rounded-2xl border border-border bg-card/70 p-3 flex flex-col md:flex-row gap-3 md:items-center"
              >
                <button
                  type="button"
                  onClick={() => setPlayingVideo(v)}
                  className="relative h-32 w-full overflow-hidden rounded-xl bg-overlay text-left md:h-20 md:w-36 shrink-0 group"
                >
                  <img
                    src={`https://img.youtube.com/vi/${v.youtube_id}/hqdefault.jpg`}
                    alt={v.title}
                    className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-75"
                  />

                  <div className="absolute inset-0 flex items-center justify-center bg-overlay/20">
                    <div className="rounded-full bg-card/90 p-2 text-card-foreground shadow-lg">
                      <PlayCircle className="h-7 w-7" />
                    </div>
                  </div>
                </button>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPlayingVideo(v)}
                      className="font-semibold text-sm truncate hover:underline text-left"
                    >
                      {v.title}
                    </button>

                    {v.is_active ? (
                      <Badge variant="secondary">active</Badge>
                    ) : (
                      <Badge variant="destructive">broken</Badge>
                    )}

                    <Badge variant="outline">{v.label}</Badge>
                  </div>

                  <p className="text-xs text-muted-foreground truncate">
                    {subjects[v.subject_key]?.name ?? v.subject_key} • {v.topic_id} • {v.subtopic} • {v.source}
                  </p>

                  {v.last_verified_at && (
                    <p className="text-[10px] text-muted-foreground">
                      Verified {new Date(v.last_verified_at).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1 shrink-0">
                  <Button size="sm" variant="default" onClick={() => setPlayingVideo(v)}>
                    <PlayCircle className="h-4 w-4 mr-1" />
                    Play
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(youtubeWatchUrl(v.youtube_id), "_blank")}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Button>

                  <Button size="sm" variant="outline" onClick={() => runVerification([v.id])} disabled={verifying}>
                    <RefreshCw className="h-4 w-4" />
                  </Button>

                  <Button size="sm" variant="outline" onClick={() => updateRow(v.id, { is_active: !v.is_active })}>
                    {v.is_active ? "Hide" : "Show"}
                  </Button>

                  <Button size="sm" variant="destructive" onClick={() => deleteRow(v.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}

            {filtered.length === 0 && (
              <div className="py-8 text-center text-muted-foreground text-sm">No videos match.</div>
            )}
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default AdminVideos;
