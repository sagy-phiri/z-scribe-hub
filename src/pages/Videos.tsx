import { useState } from "react";
import Layout from "@/components/Layout";
import { Play, Search, BookOpen, Calculator, FlaskConical, Globe, Landmark, Leaf } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface VideoItem {
  id: string;
  title: string;
  channel: string;
  subject: string;
  youtubeId: string;
}

const educationalVideos: VideoItem[] = [
  // Mathematics
  { id: "1", title: "Algebra Basics - Simplifying Expressions", channel: "Cognito", subject: "Mathematics", youtubeId: "VjI4LtbqRm0" },
  { id: "2", title: "Solving Quadratic Equations", channel: "Cognito", subject: "Mathematics", youtubeId: "TV5kDqiJ1Os" },
  { id: "3", title: "Trigonometry - SOH CAH TOA", channel: "Cognito", subject: "Mathematics", youtubeId: "PUB0TaZ7bhA" },
  { id: "4", title: "Simultaneous Equations", channel: "Cognito", subject: "Mathematics", youtubeId: "dv_wOEszOGM" },
  { id: "5", title: "Circle Theorems", channel: "Cognito", subject: "Mathematics", youtubeId: "WPWMGxav4Y0" },
  { id: "6", title: "Probability - Tree Diagrams", channel: "Cognito", subject: "Mathematics", youtubeId: "2Wig-7iHlcA" },
  // Biology
  { id: "7", title: "Cell Structure and Function", channel: "Cognito", subject: "Biology", youtubeId: "URUJD5NEXC8" },
  { id: "8", title: "Photosynthesis", channel: "Cognito", subject: "Biology", youtubeId: "ael4v-gmpGs" },
  { id: "9", title: "The Heart and Circulatory System", channel: "Cognito", subject: "Biology", youtubeId: "X9ZZ6tcxArI" },
  { id: "10", title: "Enzymes", channel: "Cognito", subject: "Biology", youtubeId: "dQK5oMTiXB0" },
  // Chemistry
  { id: "11", title: "Atomic Structure", channel: "Cognito", subject: "Chemistry", youtubeId: "KNz8oRaBStg" },
  { id: "12", title: "Balancing Chemical Equations", channel: "Cognito", subject: "Chemistry", youtubeId: "RnGu3xO2h74" },
  { id: "13", title: "Bonding - Ionic, Covalent and Metallic", channel: "Cognito", subject: "Chemistry", youtubeId: "BWAB-_F8NEM" },
  { id: "14", title: "Rates of Reaction", channel: "Cognito", subject: "Chemistry", youtubeId: "pHmBl2qvjKg" },
  // Physics
  { id: "15", title: "Forces and Motion", channel: "Cognito", subject: "Physics", youtubeId: "TqDx6aKp9po" },
  { id: "16", title: "Electricity - Current, Voltage, Resistance", channel: "Cognito", subject: "Physics", youtubeId: "MN2WrJtRiLA" },
  { id: "17", title: "Waves - Transverse and Longitudinal", channel: "Cognito", subject: "Physics", youtubeId: "RFBwOEq0il4" },
  { id: "18", title: "Energy Stores and Transfers", channel: "Cognito", subject: "Physics", youtubeId: "UUhIuF8rFL4" },
  // Geography
  { id: "19", title: "Plate Tectonics and Earthquakes", channel: "Cognito", subject: "Geography", youtubeId: "kwfNGatxUJI" },
  { id: "20", title: "Weather and Climate", channel: "Cognito", subject: "Geography", youtubeId: "XDoYBIhD92M" },
  // English
  { id: "21", title: "How to Analyse a Poem", channel: "Mr Bruff", subject: "English", youtubeId: "V_UaERh0voY" },
  { id: "22", title: "Persuasive Writing Techniques", channel: "Mr Bruff", subject: "English", youtubeId: "u0qk_ZNjKSg" },
  // History
  { id: "23", title: "World War 1 - Causes", channel: "History Matters", subject: "History", youtubeId: "Alj6w1UG3s4" },
  { id: "24", title: "The Cold War Explained", channel: "History Matters", subject: "History", youtubeId: "I79TpDe3t2g" },
];

const subjectIcons: Record<string, React.ReactNode> = {
  Mathematics: <Calculator className="h-4 w-4" />,
  Biology: <Leaf className="h-4 w-4" />,
  Chemistry: <FlaskConical className="h-4 w-4" />,
  Physics: <BookOpen className="h-4 w-4" />,
  Geography: <Globe className="h-4 w-4" />,
  English: <BookOpen className="h-4 w-4" />,
  History: <Landmark className="h-4 w-4" />,
};

const Videos = () => {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const allSubjects = [...new Set(educationalVideos.map((v) => v.subject))].sort();

  const filtered = educationalVideos.filter((v) => {
    const matchesSearch =
      v.title.toLowerCase().includes(search.toLowerCase()) ||
      v.channel.toLowerCase().includes(search.toLowerCase());
    const matchesSubject = selectedSubject ? v.subject === selectedSubject : true;
    return matchesSearch && matchesSubject;
  });

  return (
    <Layout>
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-heading font-bold text-foreground">🎬 Study Videos</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Curated educational videos from top channels like Cognito &amp; Mr Bruff
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search videos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Button
              variant={selectedSubject === null ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedSubject(null)}
            >
              All
            </Button>
            {allSubjects.map((s) => (
              <Button
                key={s}
                variant={selectedSubject === s ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedSubject(s)}
                className="gap-1.5"
              >
                {subjectIcons[s]}
                {s}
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
              <Button variant="outline" size="sm" onClick={() => setPlayingId(null)}>
                Close Player
              </Button>
            </div>
          </div>
        )}

        {/* Video grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((video) => (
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
                <h3 className="text-sm font-semibold text-card-foreground leading-snug line-clamp-2">
                  {video.title}
                </h3>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
                    {video.subject}
                  </span>
                  <span className="text-xs text-muted-foreground">{video.channel}</span>
                </div>
              </div>
            </button>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-12">
            <Play className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No videos match your search</p>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Videos;
