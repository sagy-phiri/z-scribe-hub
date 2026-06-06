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

function extractYoutubeId(input: string): string {
  const trimmed = input.trim();

  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;

  const m = trimmed.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/)([\w-]{11})/);

  return m ? m[1] : trimmed;
}

function youtubeEmbedUrl(id: string) {
  return `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;
}

function youtubeWatchUrl(id: string) {
  return `https://youtube.com/watch?v=${id}`;
}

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


  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      navigate("/auth");
      return;
    }

    (async () => {
      const email = user.email?.toLowerCase() || "";

      if (email === "saggyphiri@outlook.com") {
        setIsAdmin(true);
        return;
      }

      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "super_admin", "content_editor", "visuals_editor"])
        .maybeSingle();

      setIsAdmin(!!data);
    })();
  }, [user, authLoading, navigate]);

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("subtopic_videos")
      .select("*")
      .order("subject_key")
      .order("topic_id")
      .order("subtopic")
      .order("sort_order");

    if (error) toast.error(error.message);

    setRows((data as Video[]) ?? []);
    setLoading(false);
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

  const runVerification = async (ids?: string[]) => {
    setVerifying(true);

    try {
      const { data, error } = await supabase.functions.invoke("verify-videos", {
        body: ids ? { ids } : {},
      });

      if (error) throw error;

      toast.success(`Checked ${data.checked} — ${data.ok} ok, ${data.broken} broken`);

      load();
    } catch (e: any) {
      toast.error(e.message ?? "Verification failed");
    } finally {
      setVerifying(false);
    }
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

            <Button onClick={() => runVerification()} disabled={verifying} variant="outline">
              {verifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
              Verify all links
            </Button>
          </div>
        </div>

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

            <div className="aspect-video overflow-hidden rounded-2xl border bg-black">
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
            <Plus className="h-4 w-4" /> Add video
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>Subject</Label>
              <Select
                value={draft.subject_key}
                onValueChange={(v) => setDraft({ ...draft, subject_key: v, topic_id: "" })}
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
                onValueChange={(v) => setDraft({ ...draft, topic_id: v })}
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
                const isCustom = draft.subtopic === "__custom__" || (draft.subtopic && !subs.includes(draft.subtopic));
                return (
                  <>
                    <Select
                      value={subs.includes(draft.subtopic) ? draft.subtopic : (draft.subtopic ? "__custom__" : "")}
                      onValueChange={(v) =>
                        setDraft({ ...draft, subtopic: v === "__custom__" ? "" : v })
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
                  className="relative h-32 w-full overflow-hidden rounded-xl bg-black text-left md:h-20 md:w-36 shrink-0 group"
                >
                  <img
                    src={`https://img.youtube.com/vi/${v.youtube_id}/hqdefault.jpg`}
                    alt={v.title}
                    className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-75"
                  />

                  <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <div className="rounded-full bg-white/90 p-2 text-black shadow-lg">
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
