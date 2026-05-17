import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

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
}

const labelColors: Record<string, string> = {
  "Quick explanation": "bg-primary/15 text-primary border-primary/20",
  "Exam focus": "bg-destructive/10 text-destructive border-destructive/20",
  "Worked examples": "bg-accent/50 text-accent-foreground border-accent/30",
};

const clampTitle = (title: string) => {
  const words = title.trim().split(/\s+/);
  return words.length <= 6 ? title : `${words.slice(0, 6).join(" ")}…`;
};

const getYoutubeThumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const getYoutubeVideoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

const SubtopicVideoRow = ({ subjectKey, topicId, subtopic }: SubtopicVideoRowProps) => {
  const [videos, setVideos] = useState<DbVideo[]>([]);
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
    (async () => {
      const { data } = await supabase
        .from("subtopic_videos")
        .select("id,title,youtube_id,label,source")
        .eq("subject_key", subjectKey)
        .eq("topic_id", topicId)
        .eq("subtopic", subtopic)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (!cancelled && data) setVideos(data as DbVideo[]);
    })();
    return () => { cancelled = true; };
  }, [subjectKey, topicId, subtopic]);

  const validVideos = videos.filter((v) =>
    v.youtube_id && /^[a-zA-Z0-9_-]{10,12}$/.test(v.youtube_id.trim())
  );

  if (validVideos.length === 0) return null;

  const markWatched = (video: DbVideo) => {
    const next = new Set(watched).add(video.youtube_id);
    setWatched(next);
    try {
      localStorage.setItem("watched-video-ids", JSON.stringify([...next]));
    } catch {}
    window.open(getYoutubeVideoUrl(video.youtube_id), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mt-2 mb-1">
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
        {validVideos.map((video, i) => (
          <motion.button
            key={video.id}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.06, duration: 0.25 }}
            whileTap={{ scale: 0.97 }}
            whileHover={{ scale: 1.02, y: -2 }}
            onClick={() => markWatched(video)}
            className="group relative w-[172px] flex-shrink-0 snap-start overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-all duration-200 text-left hover:border-primary/30 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-secondary/60">
              <img
                src={getYoutubeThumbnailUrl(video.youtube_id)}
                alt={video.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-background/0 transition-colors duration-200 group-hover:bg-background/35">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/90 opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
                  <Play className="ml-0.5 h-4 w-4 text-primary-foreground" />
                </div>
              </div>
              {watched.has(video.youtube_id) && (
                <div className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground shadow-sm">
                  <Check className="h-3 w-3" />
                  Watched
                </div>
              )}
            </div>
            <div className="space-y-2 p-3">
              <p className="line-clamp-2 text-sm font-medium leading-tight text-card-foreground">
                {clampTitle(video.title)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${labelColors[video.label] || "bg-muted text-muted-foreground"}`}>
                  {video.label}
                </span>
                {video.source && (
                  <span className="inline-flex max-w-full items-center rounded-full border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    <span className="truncate">{video.source}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>YouTube</span>
                <ExternalLink className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default SubtopicVideoRow;
