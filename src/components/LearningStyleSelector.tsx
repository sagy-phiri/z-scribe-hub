import { Eye, Headphones, BookOpen, Layers } from "lucide-react";

export type LearningStyle = "visual" | "auditory" | "reading" | "mixed";

interface Props {
  value: LearningStyle;
  onChange: (style: LearningStyle) => void;
}

const styles: { key: LearningStyle; label: string; desc: string; icon: React.ReactNode; emoji: string }[] = [
  { key: "visual", label: "Visual", desc: "Diagrams, videos & illustrations", icon: <Eye className="h-6 w-6" />, emoji: "🎨" },
  { key: "auditory", label: "Auditory", desc: "Listen to explanations & audio", icon: <Headphones className="h-6 w-6" />, emoji: "🎧" },
  { key: "reading", label: "Reading/Writing", desc: "Notes, text & written summaries", icon: <BookOpen className="h-6 w-6" />, emoji: "📝" },
  { key: "mixed", label: "Mixed", desc: "Combination of all styles", icon: <Layers className="h-6 w-6" />, emoji: "🔀" },
];

const LearningStyleSelector = ({ value, onChange }: Props) => (
  <div className="grid grid-cols-2 gap-3">
    {styles.map((s) => {
      const active = value === s.key;
      return (
        <button
          key={s.key}
          type="button"
          onClick={() => onChange(s.key)}
          className={`relative rounded-xl border-2 p-4 text-center transition-all duration-200 ${
            active
              ? "border-primary bg-primary/5 shadow-md scale-[1.02]"
              : "border-border bg-card hover:border-primary/30 hover:shadow-sm"
          }`}
        >
          <span className="text-2xl block mb-2">{s.emoji}</span>
          <span className="text-sm font-heading font-semibold text-card-foreground block">{s.label}</span>
          <span className="text-[10px] text-muted-foreground mt-1 block">{s.desc}</span>
        </button>
      );
    })}
  </div>
);

export default LearningStyleSelector;
