import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Sparkles, Lightbulb, FlaskConical, Brain, Zap } from "lucide-react";

const facts: { icon: React.ReactNode; text: string; category: string }[] = [
  { icon: <FlaskConical className="h-5 w-5" />, text: "Plants convert light into energy — control light intensity in your experiments for better results.", category: "Biology" },
  { icon: <Lightbulb className="h-5 w-5" />, text: "In exams, keywords matter more than long explanations. Focus on command words like 'explain' vs 'describe'.", category: "Exam Tips" },
  { icon: <Brain className="h-5 w-5" />, text: "Spaced repetition can boost memory retention by up to 200%. Review today, tomorrow, then next week.", category: "Study Tips" },
  { icon: <Zap className="h-5 w-5" />, text: "The human brain processes images 60,000x faster than text. Use diagrams in your revision!", category: "Study Tips" },
  { icon: <FlaskConical className="h-5 w-5" />, text: "Water expands when it freezes — one of the few substances that does. This is why ice floats!", category: "Chemistry" },
  { icon: <Sparkles className="h-5 w-5" />, text: "Show your working in maths — even if the answer is wrong, you can still earn method marks.", category: "Exam Tips" },
  { icon: <Brain className="h-5 w-5" />, text: "Teaching someone else what you've learned is one of the most effective revision techniques.", category: "Study Tips" },
  { icon: <Lightbulb className="h-5 w-5" />, text: "The mitochondria is the powerhouse of the cell — but examiners want you to say it produces ATP via respiration.", category: "Biology" },
  { icon: <FlaskConical className="h-5 w-5" />, text: "In Physics, always include units in your answer. Missing units = lost marks.", category: "Physics" },
  { icon: <Zap className="h-5 w-5" />, text: "GDP measures a country's economic output — it's one of the most tested concepts in Economics.", category: "Economics" },
  { icon: <Sparkles className="h-5 w-5" />, text: "Science fair judges look for a clear hypothesis, controlled variables, and honest results analysis.", category: "Science Fair" },
  { icon: <Brain className="h-5 w-5" />, text: "Active recall (testing yourself) is 3x more effective than re-reading your notes.", category: "Study Tips" },
];

const FactLoadingScreen = () => {
  const [factIndex, setFactIndex] = useState(() => Math.floor(Math.random() * facts.length));

  useEffect(() => {
    const interval = setInterval(() => {
      setFactIndex((prev) => (prev + 1) % facts.length);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const fact = facts[factIndex];

  return (
    <div className="flex flex-col items-center justify-center py-14 px-6">
      {/* Animated spinner */}
      <div className="relative mb-6">
        <div className="h-16 w-16 border-4 border-primary/20 rounded-full" />
        <div className="h-16 w-16 border-4 border-primary border-t-transparent rounded-full animate-spin absolute inset-0" />
        <BookOpen className="h-6 w-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>

      <p className="text-foreground font-heading font-semibold mb-1">Generating your summary...</p>
      <p className="text-muted-foreground text-xs mb-6">Powered by AI • Tailored for IGCSE</p>

      {/* Fact card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={factIndex}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3 }}
          className="max-w-sm w-full bg-secondary/40 border border-border rounded-xl p-4 text-center"
        >
          <div className="flex items-center justify-center gap-2 mb-2">
            <span className="text-primary">{fact.icon}</span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              {fact.category}
            </span>
          </div>
          <p className="text-sm text-card-foreground leading-relaxed">{fact.text}</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default FactLoadingScreen;
