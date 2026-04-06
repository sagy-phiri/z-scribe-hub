import { useState } from "react";
import { motion } from "framer-motion";
import { Check, ExternalLink, Play } from "lucide-react";
import { getSubtopicVideos, getYoutubeThumbnailUrl, getYoutubeVideoUrl, type SubtopicVideo } from "@/data/subtopicVideos";

interface SubtopicVideoRowProps {
  subjectKey: string;
  topicId: string;
  subtopic: string;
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

const SubtopicVideoRow = ({ subjectKey, topicId, subtopic }: SubtopicVideoRowProps) => {
  const videos = getSubtopicVideos(subjectKey, topicId, subtopic);
  const [watched, setWatched] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem("watched-video-ids");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Filter out videos with invalid YouTube IDs
  const validVideos = videos.filter((v) => {
    if (!v.youtubeId || v.youtubeId.trim().length < 5) return false;
    // YouTube IDs are 11 characters, alphanumeric + dash + underscore
    return /^[a-zA-Z0-9_-]{10,12}$/.test(v.youtubeId.trim());
  });

  if (validVideos.length === 0) return null;

  const markWatched = (video: SubtopicVideo) => {
    const next = new Set(watched).add(video.youtubeId);
    setWatched(next);
    try {
      localStorage.setItem("watched-video-ids", JSON.stringify([...next]));
    } catch {}

    window.open(getYoutubeVideoUrl(video.youtubeId), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mt-2 mb-1">
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
        {validVideos.map((video, i) => (
          <motion.button
            key={`${subtopic}-${video.youtubeId}`}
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
                src={getYoutubeThumbnailUrl(video.youtubeId)}
                alt={video.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />

              <div className="absolute inset-0 flex items-center justify-center bg-background/0 transition-colors duration-200 group-hover:bg-background/35">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/90 opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
                  <Play className="ml-0.5 h-4 w-4 text-primary-foreground" />
                </div>
              </div>

              {watched.has(video.youtubeId) && (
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

                <span className="inline-flex max-w-full items-center rounded-full border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  <span className="truncate">{video.source}</span>
                </span>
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
