import { useState } from "react";
import LivingLayout from "@/components/LivingLayout";
import { Play, Search, BookOpen, Calculator, FlaskConical, Globe, Landmark, Leaf, Atom } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { educationalVideos, allChannels } from "@/data/videos";
import { subjects } from "@/data/subjects";

const subjectIcons: Record<string, React.ReactNode> = {
  mathematics: <Calculator className="h-4 w-4" />,
  biology: <Leaf className="h-4 w-4" />,
  chemistry: <FlaskConical className="h-4 w-4" />,
  physics: <Atom className="h-4 w-4" />,
  geography: <Globe className="h-4 w-4" />,
  history: <Landmark className="h-4 w-4" />,
  economics: <BookOpen className="h-4 w-4" />,
  businessStudies: <BookOpen className="h-4 w-4" />,
};

const Videos = () => {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const allSubjects = [...new Set(educationalVideos.map((v) => v.subject))].sort();

  const filtered = educationalVideos.filter((v) => {
    const matchesSearch =
      v.title.toLowerCase().includes(search.toLowerCase()) ||
      v.channel.toLowerCase().includes(search.toLowerCase());
    const matchesSubject = selectedSubject ? v.subject === selectedSubject : true;
    const matchesChannel = selectedChannel ? v.channel === selectedChannel : true;
    return matchesSearch && matchesSubject && matchesChannel;
  });

  // Group by subject
  const grouped = filtered.reduce<Record<string, typeof filtered>>((acc, v) => {
    (acc[v.subject] ||= []).push(v);
    return acc;
  }, {});

  return (
    <LivingLayout>
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-heading font-bold text-foreground">🎬 Study Videos</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {educationalVideos.length} curated videos from Cognito & IGCSE Study Buddy
          </p>
        </div>

        {/* Channel filter */}
        <div className="flex gap-2">
          <Button variant={selectedChannel === null ? "default" : "outline"} size="sm" onClick={() => setSelectedChannel(null)}>
            All Channels
          </Button>
          {allChannels.map((ch) => (
            <Button key={ch} variant={selectedChannel === ch ? "default" : "outline"} size="sm" onClick={() => setSelectedChannel(ch)}>
              {ch}
            </Button>
          ))}
        </div>

        {/* Subject + search filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search videos..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Button variant={selectedSubject === null ? "default" : "outline"} size="sm" onClick={() => setSelectedSubject(null)}>
              All
            </Button>
            {allSubjects.map((s) => (
              <Button key={s} variant={selectedSubject === s ? "default" : "outline"} size="sm" onClick={() => setSelectedSubject(s)} className="gap-1.5">
                {subjectIcons[s]}
                {subjects[s]?.name || s}
              </Button>
            ))}
          </div>
        </div>

        {/* Playing video */}
        {playingId && (
          <div className="bg-card rounded-xl border border-border overflow-hidden shadow-lg">
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube.com/embed/${playingId}?autoplay=1&rel=0`}
                title="Video player"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <div className="px-4 py-3 flex justify-between items-center border-t border-border">
              <p className="text-sm font-medium text-card-foreground">
                {educationalVideos.find((v) => v.youtubeId === playingId)?.title}
              </p>
              <Button variant="outline" size="sm" onClick={() => setPlayingId(null)}>Close Player</Button>
            </div>
          </div>
        )}

        {/* Grouped video grid */}
        {Object.entries(grouped).map(([subj, videos]) => (
          <div key={subj}>
            <h3 className="text-lg font-heading font-bold text-foreground mb-3 flex items-center gap-2">
              {subjects[subj]?.icon} {subjects[subj]?.name || subj}
              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">{videos.length}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {videos.map((video) => (
                <button
                  key={video.id}
                  onClick={() => setPlayingId(video.youtubeId)}
                  className="bg-card rounded-xl border border-border overflow-hidden hover:shadow-md hover:border-primary/30 transition-all text-left group"
                >
                  <div className="relative aspect-video bg-secondary">
                    <img
                      src={`https://img.youtube.com/vi/${video.youtubeId}/mqdefault.jpg`}
                      alt={video.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/20 transition-colors flex items-center justify-center">
                      <div className="bg-primary rounded-full p-3 opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100 transition-all shadow-lg">
                        <Play className="h-5 w-5 text-primary-foreground fill-current" />
                      </div>
                    </div>
                  </div>
                  <div className="p-3">
                    <h3 className="text-sm font-semibold text-card-foreground leading-snug line-clamp-2">{video.title}</h3>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">{subjects[video.subject]?.name || video.subject}</span>
                      <span className="text-xs text-muted-foreground">{video.channel}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-12">
            <Play className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No videos match your search</p>
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Videos;
