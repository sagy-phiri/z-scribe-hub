import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Play, Search } from "lucide-react";
import LivingLayout from "@/components/LivingLayout";
import Seo from "@/components/Seo";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLoader } from "@/components/states/PageLoader";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { getYoutubeEmbedUrl, getYoutubeThumbnailUrl, getYoutubeVideoUrl, getYouTubeVideoId } from "@/data/subtopicVideos";

interface VideoRow {
  id: string;
  subject_key: string;
  topic_id: string;
  subtopic: string;
  title: string;
  youtube_id: string;
  label: string;
  source: string;
  sort_order: number;
}

export default function Videos() {
  const { profile } = useProfile();
  const [selected, setSelected] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(20);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const profileSubjects = profile?.selected_subjects?.length ? profile.selected_subjects : Object.keys(subjects);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const keys = selected === "all" ? profileSubjects : [selected];
      const { data, error: loadError } = await supabase
        .from("subtopic_videos")
        .select("id,subject_key,topic_id,subtopic,title,youtube_id,label,source,sort_order")
        .eq("is_active", true)
        .in("subject_key", keys)
        .order("subject_key")
        .order("topic_id")
        .order("subtopic")
        .order("sort_order")
        .range(0, 999);
      if (loadError) throw loadError;
      setRows((data || []) as VideoRow[]);
    } catch (loadError) {
      console.error("videos load", loadError);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [selected, profile?.selected_subjects]);

  const groups = useMemo(() => {
    const map = new Map<string, { subjectKey: string; topicId: string; subtopic: string; videos: VideoRow[] }>();
    const q = debouncedSearch.trim().toLowerCase();
    for (const row of rows) {
      const key = `${row.subject_key}|${row.topic_id}|${row.subtopic}`;
      const subject = subjects[row.subject_key];
      const topic = subject?.topics?.find((item) => item.id === row.topic_id);
      const matches = !q || `${row.subtopic} ${topic?.name || ""} ${subject?.name || ""} ${row.title} ${row.source}`.toLowerCase().includes(q);
      if (!matches) continue;
      if (!map.has(key)) map.set(key, { subjectKey: row.subject_key, topicId: row.topic_id, subtopic: row.subtopic, videos: [] });
      map.get(key)!.videos.push(row);
    }
    return [...map.values()];
  }, [rows, debouncedSearch]);

  const shown = groups.slice(0, limit);
  const saveData = typeof navigator !== "undefined" && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

  return (
    <LivingLayout>
      <Seo title="Study videos — Z-Scribe" description="Short lessons for LGCSE subtopics." path="/videos" />
      <div className="space-y-5 py-5">
        <header>
          <h1 className="text-2xl font-heading font-bold text-foreground">Study videos</h1>
          <p className="mt-1 text-sm text-muted-foreground">Short lessons for every subtopic, from trusted study channels.</p>
        </header>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Button size="sm" variant={selected === "all" ? "default" : "outline"} onClick={() => setSelected("all")}>All subjects</Button>
          {profileSubjects.map((key) => (
            <Button key={key} size="sm" variant={selected === key ? "default" : "outline"} onClick={() => setSelected(key)}>
              {subjects[key]?.name || key}
            </Button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subtopics or channels" className="pl-9" />
        </div>
        {saveData && <p className="text-xs text-muted-foreground">Data saver is on: videos load only when you tap play.</p>}
        {loading ? <PageLoader rows={4} /> : error ? <ErrorState body="Couldn't load study videos. Check your connection and try again." onRetry={load} /> : groups.length === 0 ? (
          debouncedSearch ? <EmptyState icon={Search} title={`No videos match "${debouncedSearch}"`} body="Try a different search." /> :
          <EmptyState icon={Play} title="Videos for this subject are on the way" body="Try the summary and practice in the meantime." action={<Button asChild><Link to="/subjects">Go to practice</Link></Button>} />
        ) : (
          <div className="space-y-6">
            {shown.map((group) => {
              const subject = subjects[group.subjectKey];
              const topic = subject?.topics?.find((item) => item.id === group.topicId);
              return (
                <section key={`${group.subjectKey}-${group.topicId}-${group.subtopic}`} className="space-y-3">
                  <div>
                    <h2 className="font-heading text-lg font-bold text-foreground">{group.subtopic}</h2>
                    <p className="text-xs text-muted-foreground">{subject?.name || group.subjectKey} · {topic?.name || group.topicId}</p>
                  </div>
                  <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-2">
                    {group.videos.map((video) => {
                      const id = getYouTubeVideoId(video.youtube_id);
                      const playing = playingId === video.id && !!id;
                      return (
                        <article key={video.id} className="w-64 shrink-0 overflow-hidden rounded-3xl border border-glass bg-glass shadow-glass">
                          {playing ? (
                            <iframe src={getYoutubeEmbedUrl(id!)} title={video.title} className="aspect-video w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                          ) : (
                            <button type="button" className="block aspect-video w-full" onClick={() => setPlayingId(video.id)} aria-label={`Play ${video.title}`}>
                              <img src={saveData ? `https://img.youtube.com/vi/${id}/mqdefault.jpg` : getYoutubeThumbnailUrl(id || "")} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            </button>
                          )}
                          <div className="p-3">
                            <p className="line-clamp-2 text-sm font-semibold text-foreground">{video.title}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{video.source} · {video.label}</p>
                            {id && <a className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-primary" href={getYoutubeVideoUrl(id)} target="_blank" rel="noreferrer">Watch on YouTube</a>}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <Button variant="outline" size="sm" asChild><Link to={`/subjects?subject=${encodeURIComponent(group.subjectKey)}&subtopic=${encodeURIComponent(group.subtopic)}`}>Practise this subtopic</Link></Button>
                </section>
              );
            })}
            {limit < groups.length && <Button variant="outline" className="w-full" onClick={() => setLimit((value) => value + 20)}>Show more</Button>}
          </div>
        )}
      </div>
    </LivingLayout>
  );
}
