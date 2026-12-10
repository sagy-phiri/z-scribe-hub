import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, Play, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { getYouTubeVideoId } from "@/data/subtopicVideos";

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
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, "");

const getYoutubeThumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const getYoutubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const getYoutubeEmbedUrl = (id: string) => {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : "";
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1${origin}`;
};

interface VideoCardProps {
  video: DbVideo;
  videoId: string | null;
  isPlaying: boolean;
  isWatched: boolean;
  onPlay: () => void;
  onClose: () => void;
}

const VideoCard = ({ video, videoId, isPlaying, isWatched, onPlay, onClose }: VideoCardProps) => {
  const canEmbed = !!videoId;
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="relative aspect-video w-full bg-overlay">
        {isPlaying && canEmbed ? (
          <iframe
            key={videoId!}
            src={getYoutubeEmbedUrl(videoId!)}
            title={video.title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={onPlay}
            disabled={!canEmbed}
            className="group relative h-full w-full disabled:cursor-not-allowed"
            aria-label={`Play ${video.title}`}
          >
            <img
              src={getYoutubeThumbnailUrl(videoId || video.youtube_id)}
              alt={video.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-overlay/30 transition-colors group-hover:bg-overlay/45">
              {canEmbed ? (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary shadow-lg transition-transform group-hover:scale-110">
                  <Play className="ml-1 h-6 w-6 text-primary-foreground" />
                </div>
              ) : (
                <span className="rounded-full bg-overlay/70 px-3 py-1 text-[11px] font-medium text-primary-foreground">
                  Open on YouTube
                </span>
              )}
            </div>
            {isWatched && (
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
            {video.title}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                labelColors[video.label] || "bg-muted text-muted-foreground"
              }`}
            >
              {video.label}
            </span>
            {video.source && (
              <span className="inline-flex max-w-full items-center rounded-full border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                <span className="truncate">{video.source}</span>
              </span>
            )}
            {!canEmbed && (
              <span className="text-[10px] text-muted-foreground">
                Could not play inside the app.
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isPlaying && canEmbed && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close player"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <a
            href={getYoutubeWatchUrl(videoId || video.youtube_id)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:bg-secondary/60"
          >
            YouTube <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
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
      if (!topicNorms.has(normalizeKey(v.topic_id))) return false;
      if (v.subtopic === "__ALL__") return true;
      return normalizeKey(v.subtopic) === subNorm;
    });

    const seen = new Set<string>();
    const unique: DbVideo[] = [];
    for (const v of filtered) {
      const vid = getYouTubeVideoId(v.youtube_id) || v.youtube_id;
      if (seen.has(vid)) continue;
      seen.add(vid);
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

  return (
    <div className="mt-1 mb-2 flex flex-col gap-3 sm:grid sm:grid-cols-2 sm:gap-4">
      {matched.map((video, i) => {
        const videoId = getYouTubeVideoId(video.youtube_id);
        const isPlaying = playingId === video.id;
        return (
          <motion.div
            key={video.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04, duration: 0.2 }}
            className="w-full"
          >
            <VideoCard
              video={video}
              videoId={videoId}
              isPlaying={isPlaying}
              isWatched={watched.has(videoId || video.youtube_id)}
              onPlay={() => {
                if (!videoId) return;
                setPlayingId(video.id);
                markWatched(videoId);
              }}
              onClose={() => setPlayingId(null)}
            />
          </motion.div>
        );
      })}
    </div>
  );
};

export default SubtopicVideoRow;
