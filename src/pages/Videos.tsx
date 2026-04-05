import { useMemo, useState } from "react";
import LivingLayout from "@/components/LivingLayout";
import SubtopicVideoRow from "@/components/SubtopicVideoRow";
import { Play, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { subjects } from "@/data/subjects";
import { getVideoCatalog } from "@/data/subtopicVideos";

const Videos = () => {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const catalog = useMemo(() => getVideoCatalog(subjects), []);
  const allSubjects = useMemo(() => [...new Set(catalog.map((entry) => entry.subjectKey))] as string[], [catalog]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return catalog.filter((entry) => {
      const matchesSubject = selectedSubject ? entry.subjectKey === selectedSubject : true;
      const matchesSearch =
        query.length === 0 ||
        entry.subtopic.toLowerCase().includes(query) ||
        entry.topicName.toLowerCase().includes(query) ||
        entry.subjectName.toLowerCase().includes(query) ||
        entry.videos.some(
          (video) =>
            video.title.toLowerCase().includes(query) ||
            video.source.toLowerCase().includes(query) ||
            video.label.toLowerCase().includes(query),
        );

      return matchesSubject && matchesSearch;
    });
  }, [catalog, search, selectedSubject]);
  const totalVideos = filtered.reduce((sum, entry) => sum + entry.videos.length, 0);

  return (
    <LivingLayout>
      <div className="space-y-6">
        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-2xl font-heading font-bold text-foreground">
                <Play className="h-5 w-5 text-primary" />
                Study Videos
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Curated by subtopic, generated from stored video IDs, and always opened directly in YouTube.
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
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
            />
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <Button variant={selectedSubject === null ? "default" : "outline"} size="sm" onClick={() => setSelectedSubject(null)}>
              All subjects
            </Button>
            {allSubjects.map((subjectKey) => (
              <Button
                key={subjectKey}
                variant={selectedSubject === subjectKey ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedSubject(subjectKey)}
                className="gap-1.5"
              >
                <span>{subjects[subjectKey]?.icon}</span>
                {subjects[subjectKey]?.name || subjectKey}
              </Button>
            ))}
          </div>
        </div>

        {filtered.map((entry) => (
          <section key={`${entry.subjectKey}-${entry.topicId}-${entry.subtopic}`} className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-heading font-bold text-foreground">{entry.subtopic}</h3>
                <p className="text-xs text-muted-foreground">
                  {subjects[entry.subjectKey]?.icon} {entry.subjectName} • {entry.topicName}
                </p>
              </div>

              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                {entry.videos.length} videos
              </span>
            </div>

            <SubtopicVideoRow subjectKey={entry.subjectKey} topicId={entry.topicId} subtopic={entry.subtopic} />
          </section>
        ))}

        {filtered.length === 0 && (
          <div className="py-12 text-center">
            <Play className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No curated subtopic videos match that search yet.</p>
          </div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Videos;
