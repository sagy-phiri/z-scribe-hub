import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { Play, Check, ExternalLink } from "lucide-react";
import { getSubtopicVideos, type SubtopicVideo } from "@/data/subtopicVideos";
import { Badge } from "@/components/ui/badge";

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

const SubtopicVideoRow = ({ subjectKey, topicId, subtopic }: SubtopicVideoRowProps) => {
  const videos = getSubtopicVideos(subjectKey, topicId, subtopic);
  const [watched, setWatched] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem("watched-videos");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  if (videos.length === 0) return null;

  const markWatched = (video: SubtopicVideo) => {
    const next = new Set(watched).add(video.id);
    setWatched(next);
    try {
      localStorage.setItem("watched-videos", JSON.stringify([...next]));
    } catch {}
    window.open(`https://www.youtube.com/watch?v=${video.youtubeId}`, "_blank", "noopener");
  };

  return (
    <div className="mt-2 mb-1">
      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {videos.map((video, i) => (
          <motion.button
            key={video.id}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.06, duration: 0.25 }}
            whileTap={{ scale: 0.95 }}
            whileHover={{ scale: 1.03, y: -2 }}
            onClick={() => markWatched(video)}
            className="group relative flex-shrink-0 snap-start w-[180px] rounded-xl overflow-hidden bg-secondary/50 border border-border/50 shadow-sm hover:shadow-md hover:border-primary/30 transition-all duration-200 text-left focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {/* Thumbnail */}
            <div className="relative aspect-video w-full bg-muted overflow-hidden">
              <img
                src={`https://img.youtube.com/vi/${video.youtubeId}/mqdefault.jpg`}
                alt={video.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              {/* Play overlay */}
              <div className="absolute inset-0 bg-background/0 group-hover:bg-background/30 transition-colors duration-200 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-primary/90 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 shadow-lg">
                  <Play className="h-3.5 w-3.5 text-primary-foreground ml-0.5" />
                </div>
              </div>
              {/* Watched indicator */}
              {watched.has(video.id) && (
                <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-primary flex items-center justify-center shadow-sm">
                  <Check className="h-3 w-3 text-primary-foreground" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="p-2.5 space-y-1.5">
              <p className="text-xs font-medium text-card-foreground leading-tight line-clamp-2">
                {video.title}
              </p>
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${labelColors[video.label] || "bg-muted text-muted-foreground"}`}>
                  {video.label}
                </span>
                <ExternalLink className="h-2.5 w-2.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <p className="text-[10px] text-muted-foreground truncate">{video.channel}</p>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default SubtopicVideoRow;
