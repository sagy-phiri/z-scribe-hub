import { motion } from "framer-motion";
import { Flame, Clock, Target, CheckCircle2, TrendingUp, TrendingDown, Minus } from "lucide-react";

export interface Overview {
  questions_attempted: number;
  questions_correct: number;
  accuracy: number;
  assessment_average: number;
  subtopics_touched: number;
  minutes_studied: number;
  minutes_7d: number;
  minutes_prev_7d: number;
  questions_7d: number;
  questions_prev_7d: number;
  current_streak: number;
  longest_streak: number;
  readiness: number;
  readiness_band: string;
}

const Delta = ({ now, before, unit }: { now: number; before: number; unit: string }) => {
  const diff = now - before;
  const Icon = diff > 0 ? TrendingUp : diff < 0 ? TrendingDown : Minus;
  const tone = diff > 0 ? "text-stat-green" : diff < 0 ? "text-destructive" : "text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${tone}`}>
      <Icon className="h-3 w-3" />
      {diff === 0 ? "same as last week" : `${diff > 0 ? "+" : ""}${diff} ${unit} vs last week`}
    </span>
  );
};

const Ring = ({ value }: { value: number }) => {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-secondary" />
        <motion.circle
          cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round"
          className="stroke-primary"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * Math.min(value, 100)) / 100 }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-heading font-bold text-foreground">{value}</span>
        <span className="text-[10px] text-muted-foreground">out of 100</span>
      </div>
    </div>
  );
};

const Stat = ({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint?: React.ReactNode }) => (
  <div className="rounded-xl bg-secondary/40 p-3">
    <div className="flex items-center gap-1.5 text-muted-foreground">
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      <span className="text-[10px] font-medium uppercase tracking-wide">{label}</span>
    </div>
    <div className="mt-1 text-lg font-heading font-bold text-foreground">{value}</div>
    {hint && <div className="mt-0.5">{hint}</div>}
  </div>
);

const ReadinessCard = ({ o }: { o: Overview }) => {
  const answered = o.questions_attempted;
  const perTen = answered > 0 ? Math.round((o.accuracy / 100) * 10) : 0;

  return (
    <div className="rounded-2xl border border-border/40 bg-card/80 p-5 backdrop-blur-xl">
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <Ring value={o.readiness} />
        <div className="flex-1 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
            <Target className="h-3 w-3" strokeWidth={1.75} /> {o.readiness_band}
          </div>
          <h2 className="mt-2 text-xl font-heading font-bold text-foreground">Exam Readiness</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {answered === 0
              ? "Answer your first questions and this score starts telling you exactly how ready you are."
              : `Right now you get about ${perTen} out of every 10 questions right, across ${o.subtopics_touched} subtopic${o.subtopics_touched === 1 ? "" : "s"}.`}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground/80">
            Score = 55% accuracy · 25% syllabus coverage · 20% study consistency
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={CheckCircle2} label="Accuracy" value={`${o.accuracy}%`}
          hint={<span className="text-[10px] text-muted-foreground">{o.questions_correct}/{answered} correct</span>} />
        <Stat icon={Target} label="Questions" value={`${o.questions_7d}`}
          hint={<Delta now={o.questions_7d} before={o.questions_prev_7d} unit="this week" />} />
        <Stat icon={Clock} label="Study time" value={`${Math.floor(o.minutes_7d / 60)}h ${o.minutes_7d % 60}m`}
          hint={<Delta now={o.minutes_7d} before={o.minutes_prev_7d} unit="min" />} />
        <Stat icon={Flame} label="Streak" value={`${o.current_streak} day${o.current_streak === 1 ? "" : "s"}`}
          hint={<span className="text-[10px] text-muted-foreground">best {o.longest_streak}</span>} />
      </div>
    </div>
  );
};

export default ReadinessCard;
