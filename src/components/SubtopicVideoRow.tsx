import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, Play, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";

interface SubtopicVideoRowProps {
  subjectKey: string;
  topicId: string;
  subtopic: string;
}

interface DbVideo {
  id: string;
  title: string;
  youtube_id: string;
  label: string;
  source: string;
  topic_id: string;
  subtopic: string;
  sort_order: number;
  created_at?: string;
}

const labelColors: Record<string, string> = {
  "Quick explanation": "bg-primary/15 text-primary border-primary/20",
  "Exam focus": "bg-destructive/10 text-destructive border-destructive/20",
  "Worked examples": "bg-accent/50 text-accent-foreground border-accent/30",
};

const normalizeKey = (value: string) =>
  (value || "")
    .toString()
    .toLowerCase()
    .replace(/&/g, "and")
    // split camelCase
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, "");

const clampTitle = (title: string) => {
  const words = title.trim().split(/\s+/);
  return words.length <= 8 ? title : `${words.slice(0, 8).join(" ")}…`;
};

const getYoutubeThumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const getYoutubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const getYoutubeEmbedUrl = (id: string) => {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : "";
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1${origin}`;
};

const SubtopicVideoRow = ({ subjectKey, topicId, subtopic }: SubtopicVideoRowProps) => {
  const [allVideos, setAllVideos] = useState<DbVideo[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [watched, setWatched] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem("watched-video-ids");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    let cancelled = false;
    setPlayingId(null);
    (async () => {
      const { data } = await supabase
        .from("subtopic_videos")
        .select("id,title,youtube_id,label,source,topic_id,subtopic,sort_order,created_at")
        .eq("subject_key", subjectKey)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (!cancelled && data) setAllVideos(data as DbVideo[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [subjectKey, topicId, subtopic]);

  const matched = useMemo(() => {
    const subject = subjects[subjectKey];
    const topic = subject?.topics.find((t: any) => t.id === topicId);
    const topicNorms = new Set(
      [topicId, topic?.name].filter(Boolean).map((v) => normalizeKey(v as string)),
    );
    const subNorm = normalizeKey(subtopic);

    const filtered = allVideos.filter((v) => {
      const validId = v.youtube_id && /^[a-zA-Z0-9_-]{10,12}$/.test(v.youtube_id.trim());
      if (!validId) return false;
      if (!topicNorms.has(normalizeKey(v.topic_id))) return false;
      // Match exact subtopic OR topic-wide "__ALL__" entries
      if (v.subtopic === "__ALL__") return true;
      return normalizeKey(v.subtopic) === subNorm;
    });

    // Dedupe by youtube_id (keep first occurrence)
    const seen = new Set<string>();
    const unique: DbVideo[] = [];
    for (const v of filtered) {
      if (seen.has(v.youtube_id)) continue;
      seen.add(v.youtube_id);
      unique.push(v);
    }

    return unique.sort((a, b) => {
      const aExam = a.label === "Exam focus" ? 0 : 1;
      const bExam = b.label === "Exam focus" ? 0 : 1;
      if (aExam !== bExam) return aExam - bExam;
      if ((a.sort_order ?? 0) !== (b.sort_order ?? 0))
        return (a.sort_order ?? 0) - (b.sort_order ?? 0);
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }, [allVideos, subjectKey, topicId, subtopic]);

  if (matched.length === 0) return null;

  const markWatched = (id: string) => {
    const next = new Set(watched).add(id);
    setWatched(next);
    try {
      localStorage.setItem("watched-video-ids", JSON.stringify([...next]));
    } catch {}
  };

  const featured = matched[0];
  const rest = matched.slice(1);
  const isPlayingFeatured = playingId === featured.id;

  return (
    <div className="mt-1 mb-2 space-y-3">
      {/* Featured video — inline player */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="relative aspect-video w-full bg-black">
          {isPlayingFeatured ? (
            <iframe
              key={featured.youtube_id}
              src={getYoutubeEmbedUrl(featured.youtube_id)}
              title={featured.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setPlayingId(featured.id);
                markWatched(featured.youtube_id);
              }}
              className="group relative h-full w-full"
              aria-label={`Play ${featured.title}`}
            >
              <img
                src={getYoutubeThumbnailUrl(featured.youtube_id)}
                alt={featured.title}
                className="h-full w-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/45">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary shadow-lg transition-transform group-hover:scale-110">
                  <Play className="ml-1 h-6 w-6 text-primary-foreground" />
                </div>
              </div>
              {watched.has(featured.youtube_id) && (
                <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground shadow-sm">
                  <Check className="h-3 w-3" /> Watched
                </span>
              )}
            </button>
          )}
        </div>
        <div className="flex items-start justify-between gap-3 p-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold leading-tight text-card-foreground line-clamp-2">
              {featured.title}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                  labelColors[featured.label] || "bg-muted text-muted-foreground"
                }`}
              >
                {featured.label}
              </span>
              {featured.source && (
                <span className="inline-flex max-w-full items-center rounded-full border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  <span className="truncate">{featured.source}</span>
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isPlayingFeatured && (
              <button
                type="button"
                onClick={() => setPlayingId(null)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
                aria-label="Close player"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <a
              href={getYoutubeWatchUrl(featured.youtube_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:bg-secondary/60"
            >
              YouTube <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Additional videos — small horizontal cards */}
      {rest.length > 0 && (
        <div
          className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {rest.map((video, i) => {
            const isPlaying = playingId === video.id;
            return (
              <motion.div
                key={video.id}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.04, duration: 0.2 }}
                className="w-[180px] flex-shrink-0 snap-start overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm"
              >
                <div className="relative aspect-video w-full bg-black">
                  {isPlaying ? (
                    <iframe
                      key={video.youtube_id}
                      src={getYoutubeEmbedUrl(video.youtube_id)}
                      title={video.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPlayingId(video.id);
                        markWatched(video.youtube_id);
                      }}
                      className="group relative h-full w-full"
                      aria-label={`Play ${video.title}`}
                    >
                      <img
                        src={getYoutubeThumbnailUrl(video.youtube_id)}
                        alt={video.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/45">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/90 shadow-lg">
                          <Play className="ml-0.5 h-4 w-4 text-primary-foreground" />
                        </div>
                      </div>
                      {watched.has(video.youtube_id) && (
                        <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-semibold text-primary-foreground shadow-sm">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  )}
                </div>
                <div className="space-y-1.5 p-2.5">
                  <p className="line-clamp-2 text-[12px] font-medium leading-tight text-card-foreground">
                    {clampTitle(video.title)}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                      labelColors[video.label] || "bg-muted text-muted-foreground"
                    }`}
                  >
                    {video.label}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SubtopicVideoRow;
