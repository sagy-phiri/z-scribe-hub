import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Atom, BookOpen, Brain, Calculator, FlaskConical, Globe, Landmark, Leaf, Lightbulb, Sparkles, TrendingUp } from "lucide-react";
import { subjects } from "@/data/subjects";
import { getLoadingFacts, type LoadingMode } from "@/data/loadingFacts";

interface FactLoadingScreenProps {
  mode?: LoadingMode;
  subjectKey?: string;
  topicId?: string;
  subtopic?: string;
}

const subjectVisuals: Record<string, { icon: LucideIcon; orbit: [LucideIcon, LucideIcon] }> = {
  mathematics: { icon: Calculator, orbit: [Sparkles, Brain] },
  biology: { icon: Leaf, orbit: [Lightbulb, Sparkles] },
  chemistry: { icon: FlaskConical, orbit: [Sparkles, Brain] },
  physics: { icon: Atom, orbit: [Lightbulb, Brain] },
  geography: { icon: Globe, orbit: [Sparkles, Lightbulb] },
  history: { icon: Landmark, orbit: [BookOpen, Sparkles] },
  businessStudies: { icon: TrendingUp, orbit: [Lightbulb, BookOpen] },
  accounting: { icon: TrendingUp, orbit: [Calculator, BookOpen] },
  englishLanguage: { icon: BookOpen, orbit: [Sparkles, Lightbulb] },
  agriculture: { icon: Leaf, orbit: [BookOpen, Sparkles] },
  default: { icon: Brain, orbit: [Sparkles, Lightbulb] },
};

const shuffle = <T,>(items: T[]) => {
  const next = [...items];

  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }

  return next;
};

const FactLoadingScreen = ({ mode = "summary", subjectKey, topicId, subtopic }: FactLoadingScreenProps) => {
  const [factIndex, setFactIndex] = useState(0);
  const facts = useMemo(
    () => shuffle(getLoadingFacts({ mode, subjectKey, topicId, subtopic })),
    [mode, subjectKey, topicId, subtopic],
  );
  const fact = facts[factIndex] ?? facts[0];
  const subject = subjectKey ? subjects[subjectKey] : undefined;
  const visual = subjectVisuals[subjectKey ?? ""] ?? subjectVisuals.default;
  const SubjectIcon = visual.icon;
  const OrbitA = visual.orbit[0];
  const OrbitB = visual.orbit[1];

  useEffect(() => {
    if (!facts.length) return;
    setFactIndex(Math.floor(Math.random() * facts.length));
  }, [facts]);

  useEffect(() => {
    if (facts.length <= 1) return;

    const interval = setInterval(() => {
      setFactIndex((current) => (current + 1) % facts.length);
    }, 3500);

    return () => clearInterval(interval);
  }, [facts.length]);

  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="relative mb-6">
        <motion.div
          className="absolute inset-3 rounded-[2rem] bg-primary/10 blur-3xl"
          animate={{ opacity: [0.35, 0.65, 0.35], scale: [0.96, 1.03, 0.96] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />

        <motion.div
          className="relative flex h-36 w-36 items-center justify-center rounded-[2rem] border border-border bg-gradient-to-br from-card via-background to-secondary/70 shadow-xl"
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <span className="text-5xl leading-none">{subject?.icon ?? "📘"}</span>

          <div className="absolute bottom-4 right-4 rounded-xl bg-primary/10 p-2 text-primary shadow-sm">
            <SubjectIcon className="h-5 w-5" />
          </div>

          <motion.div
            className="absolute -left-2 top-5 rounded-full border border-border bg-card p-2 shadow-sm"
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <OrbitA className="h-3.5 w-3.5 text-primary" />
          </motion.div>

          <motion.div
            className="absolute -right-2 bottom-8 rounded-full border border-border bg-card p-2 shadow-sm"
            animate={{ y: [0, 5, 0] }}
            transition={{ duration: 2.9, repeat: Infinity, ease: "easeInOut" }}
          >
            <OrbitB className="h-3.5 w-3.5 text-primary" />
          </motion.div>
        </motion.div>
      </div>

      <p className="text-foreground font-heading font-semibold">
        {mode === "questions" ? "Preparing your practice set..." : "Building your summary..."}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {subtopic ? `Focused on ${subtopic}` : subject?.name ? `Focused on ${subject.name}` : "Tailored for IGCSE"}
      </p>

      {subtopic && (
        <div className="mt-3 rounded-full border border-border bg-secondary/50 px-3 py-1 text-[11px] font-medium text-muted-foreground">
          {subtopic}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={`${mode}-${subtopic}-${factIndex}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="mt-6 w-full max-w-md rounded-2xl border border-border bg-secondary/40 p-4 shadow-sm"
        >
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
              {fact?.category ?? "Study tip"}
            </span>
            <span className="rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
              {mode === "questions" ? "Practice mode" : "Summary mode"}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-card-foreground">
            {fact?.text ?? "Good revision starts with one definition, one example, and one quick self-test."}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default FactLoadingScreen;
