import Seo from "@/components/Seo";
import { useEffect, useMemo, useState } from "react";
import LivingLayout from "@/components/LivingLayout";
import { Play, Search, ExternalLink, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { subjects } from "@/data/subjects";
import { supabase } from "@/integrations/supabase/client";
import {
  getYoutubeThumbnailUrl,
  getYoutubeVideoUrl,
  getYoutubeEmbedUrl,
  getYouTubeVideoId,
} from "@/data/subtopicVideos";

type DbVideo = {
  id: string;
  subject_key: string;
  topic_id: string;
  subtopic: string;
  title: string;
  youtube_id: string;
  label: string;
  source: string;
  sort_order: number;
};

type Group = {
  subjectKey: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  subtopic: string;
  videos: DbVideo[];
};

const Videos = () => {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [rows, setRows] = useState<DbVideo[]>([]);
  const [loading, setLoading] = useState(true);

  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("subtopic_videos")
        .select("id,subject_key,topic_id,subtopic,title,youtube_id,label,source,sort_order")
        .order("subject_key")
        .order("topic_id")
        .order("subtopic")
        .order("sort_order");
      if (!cancelled) {
        if (error) console.error("videos load", error);
        setRows(data ?? []);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const groups: Group[] = useMemo(() => {
    const map = new Map<string, Group>();
    for (const v of rows) {
      const key = `${v.subject_key}|${v.topic_id}|${v.subtopic}`;
      const subject = subjects[v.subject_key];
      const topic = subject?.topics?.find((t: any) => t.id === v.topic_id);
      if (!map.has(key)) {
        map.set(key, {
          subjectKey: v.subject_key,
          subjectName: subject?.name ?? v.subject_key,
          topicId: v.topic_id,
          topicName: topic?.name ?? v.topic_id,
          subtopic: v.subtopic,
          videos: [],
        });
      }
      map.get(key)!.videos.push(v);
    }
    return Array.from(map.values());
  }, [rows]);

  const allSubjects = useMemo(
    () => Array.from(new Set(groups.map((g) => g.subjectKey))),
    [groups],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      const matchSubject = selectedSubject ? g.subjectKey === selectedSubject : true;
      const matchSearch =
        q.length === 0 ||
        g.subtopic.toLowerCase().includes(q) ||
        g.topicName.toLowerCase().includes(q) ||
        g.subjectName.toLowerCase().includes(q) ||
        g.videos.some(
          (v) =>
            v.title.toLowerCase().includes(q) ||
            v.source.toLowerCase().includes(q) ||
            v.label.toLowerCase().includes(q),
        );
      return matchSubject && matchSearch;
    });
  }, [groups, search, selectedSubject]);

  const totalVideos = filtered.reduce((sum, g) => sum + g.videos.length, 0);

  return (
    <LivingLayout>
      <Seo title="LGCSE Study Videos by Subtopic | Z-Scribe" description="Watch curated LGCSE study videos matched to every syllabus subtopic, right inside Z-Scribe." path="/videos" />
      <div className="space-y-6">
        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-heading font-bold text-foreground">
                <Play className="h-5 w-5 text-primary" />
                Study Videos
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Curated by subtopic and managed in the backend. Opens directly in YouTube.
              </p>
            </div>
            <div className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {totalVideos} clips
            </div>
          </div>

          <div className="mt-4 relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search subtopics, labels, or sources..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <Button
              variant={selectedSubject === null ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedSubject(null)}
            >
              All subjects
            </Button>
            {allSubjects.map((k) => (
              <Button
                key={k}
                variant={selectedSubject === k ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedSubject(k)}
                className="gap-1.5"
              >
                <span>{subjects[k]?.icon}</span>
                {subjects[k]?.name || k}
              </Button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="py-12 text-center text-muted-foreground">Loading videos...</div>
        )}

        {!loading &&
          filtered.map((g) => (
            <section key={`${g.subjectKey}-${g.topicId}-${g.subtopic}`} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-heading font-bold text-foreground">{g.subtopic}</h3>
                  <p className="text-xs text-muted-foreground">
                    {subjects[g.subjectKey]?.icon} {g.subjectName} • {g.topicName}
                  </p>
                </div>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                  {g.videos.length} videos
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
                {g.videos.map((v) => {
                  const vid = getYouTubeVideoId(v.youtube_id);
                  const isPlaying = playingId === v.id && !!vid;
                  return (
                    <div
                      key={v.id}
                      className="snap-start shrink-0 w-64 rounded-2xl border border-border bg-card overflow-hidden hover:border-primary transition"
                    >
                      <div className="relative aspect-video bg-overlay">
                        {isPlaying && vid ? (
                          <>
                            <iframe
                              src={getYoutubeEmbedUrl(vid)}
                              title={v.title}
                              className="h-full w-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                              allowFullScreen
                            />
                            <button
                              type="button"
                              onClick={() => setPlayingId(null)}
                              aria-label="Close player"
                              className="absolute right-1.5 top-1.5 rounded-full bg-overlay/60 p-1 text-primary-foreground hover:bg-overlay/80"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => vid && setPlayingId(v.id)}
                            disabled={!vid}
                            className="group relative h-full w-full"
                            aria-label={`Play ${v.title}`}
                          >
                            <img
                              src={getYoutubeThumbnailUrl(vid || v.youtube_id)}
                              alt={v.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-overlay/30 transition group-hover:bg-overlay/50">
                              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary shadow-lg transition-transform group-hover:scale-110">
                                <Play className="ml-0.5 h-5 w-5 text-primary-foreground" />
                              </div>
                            </div>
                          </button>
                        )}
                      </div>
                      <div className="p-3 space-y-1.5">
                        <p className="text-sm font-semibold text-foreground line-clamp-2">{v.title}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">{v.label}</span>
                          <span>•</span>
                          <span className="truncate">{v.source}</span>
                        </div>
                        <a
                          href={getYoutubeVideoUrl(vid || v.youtube_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary"
                        >
                          Open on YouTube <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

        {!loading && filtered.length === 0 && (
          <div className="py-12 text-center">
            <Play className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">
              No videos in the catalog yet. Add some via the admin page (next step).
            </p>
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Videos;
