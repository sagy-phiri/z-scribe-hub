import { useState, useCallback, useRef, useEffect } from "react";
import { X, BookOpen, Brain, Sparkles, ChevronRight, Volume2, VolumeX, PenLine, Lightbulb, Target, CheckCircle2, FlaskConical, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import ActiveNotes from "@/components/ActiveNotes";
import SubtopicVideoRow from "@/components/SubtopicVideoRow";
import FactLoadingScreen from "@/components/FactLoadingScreen";
import DiagramRenderer, { tryParseDiagram, type DiagramSpec } from "@/components/DiagramRenderer";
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

const renderMathInText = (text: string): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    const displayMatch = remaining.match(/\$\$(.*?)\$\$/s);
    const inlineMatch = remaining.match(/\$(.*?)\$/);
    const match = displayMatch && inlineMatch
      ? (displayMatch.index! <= inlineMatch.index! ? displayMatch : inlineMatch)
      : displayMatch || inlineMatch;

    if (!match || match.index === undefined) {
      parts.push(<span key={key++}>{remaining}</span>);
      break;
    }
    if (match.index > 0) {
      parts.push(<span key={key++}>{remaining.slice(0, match.index)}</span>);
    }
    const isDisplay = match[0].startsWith("$$");
    const latex = match[1];
    try {
      const html = katex.renderToString(latex, { throwOnError: false, displayMode: isDisplay });
      parts.push(
        <span key={key++} className={isDisplay ? "block my-3 text-center overflow-x-auto" : "inline"} dangerouslySetInnerHTML={{ __html: html }} />
      );
    } catch {
      parts.push(<code key={key++} className="text-destructive bg-destructive/10 px-1 rounded text-xs">{latex}</code>);
    }
    remaining = remaining.slice(match.index + match[0].length);
  }
  return parts;
};

interface ParsedSection {
  type: "key-idea" | "core-points" | "example" | "exam-tip" | "formulas" | "generic";
  title: string;
  lines: string[];
}

const sectionMeta: Record<string, { icon: React.ReactNode; bg: string; border: string }> = {
  "key-idea": { icon: <Lightbulb className="h-4 w-4 text-primary" />, bg: "bg-primary/5", border: "border-primary/20" },
  "definitions": { icon: <BookOpen className="h-4 w-4 text-primary" />, bg: "bg-accent/20", border: "border-accent/30" },
  "core-points": { icon: <CheckCircle2 className="h-4 w-4 text-primary" />, bg: "bg-accent/30", border: "border-accent/40" },
  "diagrams": { icon: <FlaskConical className="h-4 w-4 text-primary" />, bg: "bg-primary/5", border: "border-primary/15" },
  "example": { icon: <FlaskConical className="h-4 w-4 text-primary" />, bg: "bg-secondary/50", border: "border-border" },
  "exam-tip": { icon: <Target className="h-4 w-4 text-destructive" />, bg: "bg-destructive/5", border: "border-destructive/20" },
  "formulas": { icon: <Sparkles className="h-4 w-4 text-primary" />, bg: "bg-primary/5", border: "border-primary/20" },
  "generic": { icon: <BookOpen className="h-4 w-4 text-muted-foreground" />, bg: "bg-secondary/40", border: "border-border" },
};

const classifySection = (title: string): string => {
  const t = title.toLowerCase();
  if (t.includes("key idea") || t.includes("quick summary") || t.includes("summary")) return "key-idea";
  if (t.includes("definition")) return "definitions";
  if (t.includes("detailed note") || t.includes("core point") || t.includes("key concept") || t.includes("main idea") || t.includes("important point")) return "core-points";
  if (t.includes("diagram") || t.includes("visual")) return "diagrams";
  if (t.includes("example") || t.includes("application") || t.includes("real-life") || t.includes("real life") || t.includes("scenario")) return "example";
  if (t.includes("exam") || t.includes("tip") || t.includes("memory") || t.includes("trick") || t.includes("mnemonic")) return "exam-tip";
  if (t.includes("formula") || t.includes("equation")) return "formulas";
  if (t.includes("practice") || t.includes("question")) return "core-points";
  return "generic";
};

const parseSections = (text: string): ParsedSection[] => {
  const cleaned = text
    .replace(/\*\*\*/g, "").replace(/\*\*/g, "").replace(/\*/g, "")
    .replace(/###\s*/g, "").replace(/##\s*/g, "").replace(/#\s*/g, "");

  const lines = cleaned.split("\n");
  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;
  let inCodeBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();

    // Handle code blocks (ASCII diagrams)
    if (trimmed.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      if (inCodeBlock && current) {
        current.lines.push("```");
      } else if (!inCodeBlock && current) {
        current.lines.push("```");
      }
      continue;
    }

    if (inCodeBlock) {
      if (current) current.lines.push(line); // preserve original spacing
      continue;
    }

    if (!trimmed) continue;

    // Detect section headers (emoji-prefixed lines)
    if (/^[🎯📚🔢💡🌟✍️⚡🧠📝🔬🔑📖✅💪🧪🔍📊🎓🧮⚗️🔋💫🌍]/.test(trimmed)) {
      if (current) sections.push(current);
      const type = classifySection(trimmed);
      current = { type: type as ParsedSection["type"], title: trimmed, lines: [] };
    } else {
      if (!current) {
        current = { type: "key-idea", title: "Overview", lines: [] };
      }
      current.lines.push(trimmed);
    }
  }
  if (current) sections.push(current);
  return sections;
};

const SectionCard = ({ section, index }: { section: ParsedSection; index: number }) => {
  const meta = sectionMeta[section.type] || sectionMeta.generic;
  const isExamTip = section.type === "exam-tip";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.35, ease: "easeOut" }}
      className={`rounded-2xl border ${meta.border} ${meta.bg} p-4 space-y-3 ${isExamTip ? "ring-1 ring-amber-500/20" : ""}`}
    >
      {/* Section Header */}
      <div className="flex items-center gap-2.5">
        <div className="rounded-lg bg-card p-1.5 shadow-sm border border-border/50">
          {meta.icon}
        </div>
        <h4 className="text-sm font-heading font-bold text-foreground leading-tight">{section.title}</h4>
      </div>

      {/* Section Content */}
      <div className="space-y-1.5 pl-1">
        {(() => {
          const rendered: React.ReactNode[] = [];
          let codeBlockLines: string[] = [];
          let inCode = false;

          section.lines.forEach((line, i) => {
            if (line === "```") {
              if (inCode) {
                // End code block - try diagram first, else ASCII fallback
                const raw = codeBlockLines.join("\n").trim();
                const spec = tryParseDiagram(raw);
                if (spec) {
                  rendered.push(<DiagramRenderer key={`diag-${i}`} spec={spec} />);
                } else {
                  rendered.push(
                    <div key={`code-${i}`} className="bg-card border border-border rounded-xl p-3 my-2 overflow-x-auto">
                      <pre className="text-[11px] leading-relaxed text-foreground font-mono whitespace-pre">{codeBlockLines.join("\n")}</pre>
                    </div>
                  );
                }
                codeBlockLines = [];
              }
              inCode = !inCode;
              return;
            }

            if (inCode) {
              codeBlockLines.push(line);
              return;
            }

            // Bullet points
            if (line.startsWith("•") || line.startsWith("-") || line.startsWith("→")) {
            const content = line.replace(/^[•\-→]\s*/, "");
            const colonIdx = content.indexOf(":");

            rendered.push(
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.08 + i * 0.03, duration: 0.25 }}
                className="flex gap-2.5 py-1.5 pl-2 border-l-2 border-primary/20 hover:border-primary/50 hover:bg-card/50 rounded-r-lg transition-all"
              >
                <ChevronRight className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                <p className="text-card-foreground text-[13px] leading-relaxed">
                  {colonIdx > 0 && colonIdx < 50 ? (
                    <>
                      <span className="font-semibold text-foreground">{content.slice(0, colonIdx)}</span>
                      <span className="text-muted-foreground">:</span>
                      {renderMathInText(content.slice(colonIdx + 1))}
                    </>
                  ) : renderMathInText(content)}
                </p>
              </motion.div>
            );
            return;
          }

          // Numbered items
          if (/^\d+[\.\)]/.test(line)) {
            const num = line.match(/^(\d+)/)?.[1];
            const content = line.replace(/^\d+[\.\)]\s*/, "");
            rendered.push(
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.08 + i * 0.03, duration: 0.25 }}
                className="flex gap-2.5 py-1.5 pl-1"
              >
                <span className="bg-primary text-primary-foreground text-[10px] font-bold rounded-full h-5 w-5 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  {num}
                </span>
                <p className="text-card-foreground text-[13px] leading-relaxed">{renderMathInText(content)}</p>
              </motion.div>
            );
            return;
          }

          // Math/formula lines
          if (line.includes("$")) {
            rendered.push(
              <div key={i} className="bg-card/80 border border-border/50 rounded-xl px-3 py-2 my-1">
                <div className="text-card-foreground text-[13px] leading-relaxed">{renderMathInText(line)}</div>
              </div>
            );
            return;
          }

          // Regular text
          rendered.push(
            <p key={i} className="text-card-foreground text-[13px] leading-relaxed pl-1">{renderMathInText(line)}</p>
          );
          });

          return rendered;
        })()}
      </div>
    </motion.div>
  );
};

const SummaryModal = ({ summary, loading, error, onClose, onPractice, subtopicName, subjectKey, topicId, learningStyle = "mixed" }: SummaryModalProps) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [showNotes, setShowNotes] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const showAudio = learningStyle === "auditory" || learningStyle === "mixed";
  const showNotesPrompt = learningStyle === "reading" || learningStyle === "mixed";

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

  if (!loading && !summary && !error) return null;

  const sections = summary ? parseSections(summary) : [];

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-border"
          >
            {loading && <FactLoadingScreen mode="summary" subjectKey={subjectKey} topicId={topicId} subtopic={subtopicName} />}

            {error && (
              <div className="text-center py-12 px-6">
                <div className="bg-destructive/10 rounded-full h-16 w-16 flex items-center justify-center mx-auto mb-4">
                  <AlertTriangle className="h-8 w-8 text-destructive" />
                </div>
                <p className="text-destructive font-heading font-bold text-lg">{error}</p>
                <Button onClick={onClose} variant="outline" className="mt-4">Go Back</Button>
              </div>
            )}

            {summary && !loading && (
              <>
                {/* Header */}
                <div className="bg-gradient-to-r from-primary/15 via-primary/5 to-accent/10 px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="bg-primary rounded-xl p-2 shadow-sm shrink-0">
                      <BookOpen className="h-4 w-4 text-primary-foreground" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-heading font-bold text-card-foreground leading-tight truncate">
                        {subtopicName || "Topic Summary"}
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                        <Sparkles className="h-3 w-3 shrink-0" /> AI study guide • {sections.length} sections
                      </p>
                    </div>
                  </div>
                  <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-secondary p-2 shrink-0">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Content */}
                <div className="overflow-y-auto flex-1 px-4 py-4 space-y-3">
                  {/* Audio controls */}
                  {showAudio && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center gap-3 bg-secondary/30 rounded-xl p-2.5 border border-border"
                    >
                      <Button size="sm" variant={isSpeaking ? "destructive" : "default"} onClick={handleSpeak} className="gap-1.5 h-8 text-xs">
                        {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                        {isSpeaking ? "Stop" : "Listen"}
                      </Button>
                      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        {[0.75, 1, 1.25, 1.5].map((r) => (
                          <button
                            key={r}
                            onClick={() => setSpeechRate(r)}
                            className={`px-1.5 py-0.5 rounded transition-colors ${speechRate === r ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-secondary/80"}`}
                          >
                            {r}x
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* Videos */}
                  {subjectKey && topicId && subtopicName && (
                    <SubtopicVideoRow subjectKey={subjectKey} topicId={topicId} subtopic={subtopicName} />
                  )}

                  {/* Sections */}
                  {sections.map((section, i) => (
                    <SectionCard key={i} section={section} index={i} />
                  ))}
                </div>

                {/* Footer */}
                <div className="border-t border-border px-5 py-3.5 bg-secondary/20 shrink-0">
                  <div className="flex gap-2.5">
                    <Button onClick={onPractice} className="flex-1 gap-2 shadow-sm h-9 text-sm">
                      <Brain className="h-4 w-4" />
                      Practice Questions
                    </Button>
                    {showNotesPrompt && subjectKey && topicId && subtopicName && (
                      <Button variant="outline" onClick={() => setShowNotes(true)} className="gap-1.5 h-9 text-sm">
                        <PenLine className="h-3.5 w-3.5" />
                        Notes
                      </Button>
                    )}
                    <Button variant="outline" onClick={onClose} className="h-9 text-sm">Close</Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground text-center mt-2">
                    BY RETHABILE PHIRI • Z-scribe LGCSE Study Hub
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {showNotes && subjectKey && topicId && subtopicName && (
        <ActiveNotes subjectKey={subjectKey} topicId={topicId} subtopic={subtopicName} onClose={() => setShowNotes(false)} />
      )}
    </>
  );
};

export default SummaryModal;
