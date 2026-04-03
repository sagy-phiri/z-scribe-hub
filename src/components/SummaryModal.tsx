import { useState, useCallback, useRef, useEffect } from "react";
import { X, BookOpen, Brain, Sparkles, ChevronRight, Play, Volume2, VolumeX, PenLine, Eye, Lightbulb, FlaskConical, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import ActiveNotes from "@/components/ActiveNotes";
import SubtopicVideoRow from "@/components/SubtopicVideoRow";
import FactLoadingScreen from "@/components/FactLoadingScreen";
import katex from "katex";
import "katex/dist/katex.min.css";

interface SummaryModalProps {
  summary: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onPractice: () => void;
  subtopicName?: string;
  subjectKey?: string;
  topicId?: string;
  learningStyle?: string;
}

// Render LaTeX equations inline using KaTeX
const renderMathInText = (text: string): React.ReactNode[] => {
  // Match $$...$$ (display) and $...$ (inline)
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    // Display math $$...$$
    const displayMatch = remaining.match(/\$\$(.*?)\$\$/s);
    // Inline math $...$
    const inlineMatch = remaining.match(/\$(.*?)\$/);

    const match = displayMatch && inlineMatch
      ? (displayMatch.index! <= inlineMatch.index! ? displayMatch : inlineMatch)
      : displayMatch || inlineMatch;

    if (!match || match.index === undefined) {
      parts.push(<span key={key++}>{remaining}</span>);
      break;
    }

    // Text before the match
    if (match.index > 0) {
      parts.push(<span key={key++}>{remaining.slice(0, match.index)}</span>);
    }

    const isDisplay = match[0].startsWith("$$");
    const latex = match[1];

    try {
      const html = katex.renderToString(latex, {
        throwOnError: false,
        displayMode: isDisplay,
      });
      parts.push(
        <span
          key={key++}
          className={isDisplay ? "block my-3 text-center overflow-x-auto" : "inline"}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } catch {
      parts.push(<code key={key++} className="text-destructive bg-destructive/10 px-1 rounded text-xs">{latex}</code>);
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return parts;
};

// Visual learner icons for sections
const sectionIcons = [
  <Eye className="h-4 w-4" />,
  <Lightbulb className="h-4 w-4" />,
  <FlaskConical className="h-4 w-4" />,
  <Zap className="h-4 w-4" />,
  <Brain className="h-4 w-4" />,
];

const SummaryModal = ({ summary, loading, error, onClose, onPractice, subtopicName, subjectKey, topicId, learningStyle = "mixed" }: SummaryModalProps) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [showNotes, setShowNotes] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const isVisual = learningStyle === "visual" || learningStyle === "mixed";

  const handleSpeak = useCallback(() => {
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const clean = summary
      .replace(/\$\$?.*?\$\$?/g, "equation")
      .replace(/[#*→•\-]/g, "")
      .replace(/\n+/g, ". ")
      .replace(/\s+/g, " ");
    const utt = new SpeechSynthesisUtterance(clean);
    utt.rate = speechRate;
    utt.onend = () => setIsSpeaking(false);
    utteranceRef.current = utt;
    window.speechSynthesis.speak(utt);
    setIsSpeaking(true);
  }, [summary, speechRate, isSpeaking]);

  // Find ALL relevant videos for this topic
  const topicVideos = subjectKey && topicId
    ? educationalVideos.filter((v) => v.subject === subjectKey && v.topic === topicId)
    : [];

  const showVideo = learningStyle === "visual" || learningStyle === "mixed";
  const showAudio = learningStyle === "auditory" || learningStyle === "mixed";
  const showNotesPrompt = learningStyle === "reading" || learningStyle === "mixed";

  if (!loading && !summary && !error) return null;

  const renderFormattedSummary = (text: string) => {
    const cleaned = text
      .replace(/\*\*\*/g, "")
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/##\s*/g, "")
      .replace(/###\s*/g, "")
      .replace(/#\s*/g, "");

    const lines = cleaned.split("\n");
    let sectionIndex = 0;

    return lines.map((line, i) => {
      const trimmed = line.trim();
      if (!trimmed) return null;

      // Section headers with emoji
      if (/^[🎯📚🔢💡🌟✍️⚡🧠📝🔬🔑📖✅💪🧪🔍📊🎓🧮⚗️🔋💫🌍]/.test(trimmed)) {
        sectionIndex++;
        const colors = [
          "from-primary/20 to-primary/5 border-primary/40",
          "from-accent/20 to-accent/5 border-accent/40",
          "from-stat-purple/20 to-stat-purple/5 border-stat-purple/40",
          "from-stat-amber/20 to-stat-amber/5 border-stat-amber/40",
          "from-stat-blue/20 to-stat-blue/5 border-stat-blue/40",
        ];
        const colorClass = colors[(sectionIndex - 1) % colors.length];
        return (
          <div key={i} className={`mt-6 mb-3 first:mt-0 bg-gradient-to-r ${colorClass} border-l-4 rounded-r-xl px-4 py-3 flex items-center gap-3`}>
            {isVisual && (
              <div className="bg-card rounded-lg p-1.5 shadow-sm shrink-0">
                {sectionIcons[(sectionIndex - 1) % sectionIcons.length]}
              </div>
            )}
            <h4 className="text-base font-heading font-bold text-foreground">{trimmed}</h4>
          </div>
        );
      }

      // Formula/equation line (visual: render in a highlighted box)
      if (trimmed.includes("$") || trimmed.match(/[=+\-×÷].*[=+\-×÷]/) || trimmed.match(/^\s*[A-Z][a-z]?\s*[+→=]/)) {
        if (trimmed.includes("$")) {
          return (
            <div key={i} className={`my-3 ${isVisual ? "bg-gradient-to-r from-primary/5 to-accent/5 border border-primary/20 rounded-xl px-4 py-3 shadow-sm" : "px-2"}`}>
              <div className="text-card-foreground text-sm leading-relaxed">
                {renderMathInText(trimmed)}
              </div>
            </div>
          );
        }
      }

      // Bullet points
      if (trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("→")) {
        const content = trimmed.replace(/^[•\-→]\s*/, "");
        const colonIdx = content.indexOf(":");
        
        if (isVisual && colonIdx > 0 && colonIdx < 60) {
          // Visual: card-style key-value pairs
          return (
            <div key={i} className="flex gap-3 py-2.5 pl-3 ml-2 border-l-2 border-primary/30 hover:border-primary hover:bg-primary/5 rounded-r-xl transition-all group">
              <div className="bg-primary/10 rounded-lg p-1 shrink-0 mt-0.5 group-hover:bg-primary/20 transition-colors">
                <ChevronRight className="h-3.5 w-3.5 text-primary" />
              </div>
              <p className="text-card-foreground text-sm leading-relaxed">
                <span className="font-bold text-foreground bg-primary/10 px-1.5 py-0.5 rounded-md">{content.slice(0, colonIdx)}</span>
                <span className="text-muted-foreground mx-1">—</span>
                {renderMathInText(content.slice(colonIdx + 1))}
              </p>
            </div>
          );
        }
        
        if (colonIdx > 0 && colonIdx < 60) {
          return (
            <div key={i} className="flex gap-3 py-2 pl-3 ml-2 border-l-2 border-muted hover:border-primary/50 hover:bg-secondary/30 rounded-r-lg transition-colors">
              <ChevronRight className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <p className="text-card-foreground text-sm leading-relaxed">
                <span className="font-semibold text-foreground bg-primary/5 px-1 rounded">{content.slice(0, colonIdx)}</span>
                <span className="text-muted-foreground">:</span>
                {renderMathInText(content.slice(colonIdx + 1))}
              </p>
            </div>
          );
        }
        return (
          <div key={i} className="flex gap-3 py-2 pl-3 ml-2 border-l-2 border-muted hover:border-primary/50 hover:bg-secondary/30 rounded-r-lg transition-colors">
            <ChevronRight className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <p className="text-card-foreground text-sm leading-relaxed">{renderMathInText(content)}</p>
          </div>
        );
      }

      // Numbered items
      if (/^\d+[\.\)]/.test(trimmed)) {
        const num = trimmed.match(/^(\d+)/)?.[1];
        const content = trimmed.replace(/^\d+[\.\)]\s*/, "");
        return (
          <div key={i} className={`flex gap-3 py-2.5 pl-2 ml-1 group ${isVisual ? "hover:bg-primary/5 rounded-xl transition-colors" : ""}`}>
            <span className="bg-primary text-primary-foreground text-xs font-bold rounded-full h-6 w-6 flex items-center justify-center shrink-0 mt-0.5 shadow-sm group-hover:scale-110 transition-transform">
              {num}
            </span>
            <p className="text-card-foreground text-sm leading-relaxed">{renderMathInText(content)}</p>
          </div>
        );
      }

      return (
        <p key={i} className="text-card-foreground text-sm leading-relaxed mb-2 pl-2">{renderMathInText(trimmed)}</p>
      );
    });
  };

  return (
    <>
      <div className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-border">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 px-6">
              <div className="relative">
                <div className="h-16 w-16 border-4 border-primary/20 rounded-full" />
                <div className="h-16 w-16 border-4 border-primary border-t-transparent rounded-full animate-spin absolute inset-0" />
                <BookOpen className="h-6 w-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <p className="mt-5 text-foreground font-heading font-semibold">Generating your summary...</p>
              <p className="mt-1 text-muted-foreground text-sm">Powered by AI • Tailored for LGCSE</p>
            </div>
          )}

          {error && (
            <div className="text-center py-12 px-6">
              <div className="bg-destructive/10 rounded-full h-16 w-16 flex items-center justify-center mx-auto mb-4">
                <X className="h-8 w-8 text-destructive" />
              </div>
              <p className="text-destructive font-heading font-bold text-lg">{error}</p>
              <Button onClick={onClose} variant="outline" className="mt-4">Go Back</Button>
            </div>
          )}

          {summary && !loading && (
            <>
              {/* Header */}
              <div className="bg-gradient-to-r from-primary/15 via-primary/5 to-accent/10 px-6 py-5 border-b border-border flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="bg-primary rounded-xl p-2.5 shadow-sm">
                    <BookOpen className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="text-lg font-heading font-bold text-card-foreground leading-tight">
                      {subtopicName || "Topic Summary"}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> AI-generated study guide
                      {isVisual && <span className="ml-1 bg-primary/10 text-primary px-1.5 py-0.5 rounded-full text-[10px] font-medium">Visual Mode</span>}
                    </p>
                  </div>
                </div>
                <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-secondary p-2">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Content */}
              <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
                {/* Auditory controls */}
                {showAudio && (
                  <div className="flex items-center gap-3 bg-secondary/30 rounded-xl p-3 border border-border">
                    <Button size="sm" variant={isSpeaking ? "destructive" : "default"} onClick={handleSpeak} className="gap-2">
                      {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      {isSpeaking ? "Stop" : "Listen"}
                    </Button>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      Speed:
                      {[0.75, 1, 1.25, 1.5].map((r) => (
                        <button
                          key={r}
                          onClick={() => setSpeechRate(r)}
                          className={`px-2 py-0.5 rounded ${speechRate === r ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-secondary/80"}`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Video embed for visual learners — show multiple */}
                {showVideo && topicVideos.length > 0 && (
                  <div className="space-y-3">
                    <div className="rounded-xl overflow-hidden border border-border shadow-sm">
                      <div className="aspect-video">
                        <iframe
                          src={`https://www.youtube.com/embed/${topicVideos[0].youtubeId}?rel=0`}
                          title={topicVideos[0].title}
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                      <div className="px-3 py-2 bg-secondary/20 flex items-center gap-2">
                        <Play className="h-3 w-3 text-primary" />
                        <span className="text-xs text-muted-foreground">{topicVideos[0].title} • {topicVideos[0].channel}</span>
                      </div>
                    </div>
                    {/* Additional related videos as thumbnails */}
                    {topicVideos.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {topicVideos.slice(1, 4).map((v) => (
                          <a
                            key={v.id}
                            href={`https://www.youtube.com/watch?v=${v.youtubeId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 w-36 rounded-lg border border-border overflow-hidden hover:border-primary/40 transition-colors group"
                          >
                            <img
                              src={`https://img.youtube.com/vi/${v.youtubeId}/mqdefault.jpg`}
                              alt={v.title}
                              className="w-full aspect-video object-cover"
                              loading="lazy"
                            />
                            <div className="p-1.5">
                              <p className="text-[10px] text-card-foreground leading-tight line-clamp-2 font-medium">{v.title}</p>
                              <p className="text-[9px] text-muted-foreground mt-0.5">{v.channel}</p>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Summary text */}
                <div className="max-w-none space-y-1">
                  {renderFormattedSummary(summary)}
                </div>

                {/* Visual mode: key takeaway card */}
                {isVisual && (
                  <div className="bg-gradient-to-br from-primary/10 via-accent/5 to-primary/5 border border-primary/20 rounded-2xl p-4 mt-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <span className="text-xs font-bold text-primary uppercase tracking-wider">Quick Recall</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Close your eyes and try to recall the key points. Visual memory works best when you actively reconstruct what you learned!
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-border px-6 py-4 bg-secondary/20 shrink-0">
                <div className="flex gap-3 mb-3">
                  <Button onClick={onPractice} className="flex-1 gap-2 shadow-sm">
                    <Brain className="h-4 w-4" />
                    Practice Questions
                  </Button>
                  {showNotesPrompt && subjectKey && topicId && subtopicName && (
                    <Button variant="outline" onClick={() => setShowNotes(true)} className="gap-2">
                      <PenLine className="h-4 w-4" />
                      Take Notes
                    </Button>
                  )}
                  <Button variant="outline" onClick={onClose}>Close</Button>
                </div>
                <p className="text-[10px] text-muted-foreground text-center">
                  BY RETHABILE PHIRI • Z-scribe LGCSE Study Hub
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {showNotes && subjectKey && topicId && subtopicName && (
        <ActiveNotes
          subjectKey={subjectKey}
          topicId={topicId}
          subtopic={subtopicName}
          onClose={() => setShowNotes(false)}
        />
      )}
    </>
  );
};

export default SummaryModal;
