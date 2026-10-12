import { Link } from "react-router-dom";
import { Sparkles, ArrowRight, AlertCircle, Flame, Compass, Trophy } from "lucide-react";
import { subjects } from "@/data/subjects";
import type { Overview } from "./ReadinessCard";
import type { SubjectRow } from "./SubjectBreakdown";

interface Insight { icon: any; tone: string; title: string; body: string; cta: string; to: string }

const buildInsights = (o: Overview, rows: SubjectRow[]): Insight[] => {
  const list: Insight[] = [];
  const attempted = rows.filter((r) => r.questions_attempted > 0);
  const weakest = [...attempted].sort((a, b) => a.accuracy - b.accuracy)[0];
  const untouched = rows.find((r) => r.questions_attempted === 0);
  const stale = [...attempted]
    .filter((r) => r.last_studied_at && Date.now() - new Date(r.last_studied_at).getTime() > 5 * 864e5)
    .sort((a, b) => new Date(a.last_studied_at!).getTime() - new Date(b.last_studied_at!).getTime())[0];
  const name = (k: string) => subjects[k]?.name || k;

  if (o.questions_attempted === 0) {
    list.push({ icon: Compass, tone: "text-primary bg-primary/10", title: "Start your first set",
      body: "Five quick questions are enough to unlock your readiness score.", cta: "Practise now", to: "/subjects" });
  }
  if (weakest && weakest.accuracy < 70) {
    list.push({ icon: AlertCircle, tone: "text-destructive bg-destructive/10", title: `Fix ${name(weakest.subject_key)} first`,
      body: `You're at ${weakest.accuracy}% here — your biggest jump in marks is waiting in this subject.`, cta: "Practise weak spots", to: "/subjects" });
  }
  if (stale) {
    list.push({ icon: Compass, tone: "text-stat-amber bg-stat-amber/10", title: `${name(stale.subject_key)} is fading`,
      body: "You haven't touched it in 5+ days. A short review now stops you forgetting it.", cta: "Quick review", to: "/subjects" });
  } else if (untouched) {
    list.push({ icon: Compass, tone: "text-stat-blue bg-stat-blue/10", title: `Open ${name(untouched.subject_key)}`,
      body: "No questions answered yet — coverage counts for 25% of your readiness.", cta: "Begin", to: "/subjects" });
  }
  if (o.current_streak === 0) {
    list.push({ icon: Flame, tone: "text-stat-amber bg-stat-amber/10", title: "Restart your streak",
      body: "One session today puts you back on the board.", cta: "Study today", to: "/timetable" });
  } else if (o.current_streak >= o.longest_streak && o.current_streak > 1) {
    list.push({ icon: Trophy, tone: "text-stat-green bg-stat-green/10", title: `Personal best: ${o.current_streak} days`,
      body: "You're on your longest streak ever. Keep it alive today.", cta: "Keep going", to: "/subjects" });
  }
  if (list.length === 0) {
    list.push({ icon: Trophy, tone: "text-stat-green bg-stat-green/10", title: "Test yourself under pressure",
      body: "Your basics look strong. A timed mock paper shows real exam readiness.", cta: "Try a mock exam", to: "/exam" });
  }
  return list.slice(0, 3);
};

const CoachInsights = ({ o, rows }: { o: Overview; rows: SubjectRow[] }) => {
  const insights = buildInsights(o, rows);
  return (
    <div className="rounded-2xl border border-border/40 bg-card/80 p-5 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2">
        <div className="rounded-lg bg-primary/10 p-2">
          <Sparkles className="h-4 w-4 text-primary" strokeWidth={1.75} />
        </div>
        <div>
          <h3 className="font-heading font-semibold text-foreground">Your next moves</h3>
          <p className="text-[11px] text-muted-foreground">Picked from your own results</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {insights.map((it, i) => (
          <Link key={i} to={it.to}
            className="group flex flex-col rounded-xl bg-secondary/40 p-4 transition-all hover:-translate-y-0.5 hover:bg-secondary/70">
            <div className={`mb-2 w-fit rounded-lg p-1.5 ${it.tone}`}>
              <it.icon className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="text-sm font-semibold text-foreground">{it.title}</div>
            <p className="mt-1 flex-1 text-xs text-muted-foreground">{it.body}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
              {it.cta} <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default CoachInsights;
