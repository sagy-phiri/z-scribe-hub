import { motion } from "framer-motion";
import { subjects } from "@/data/subjects";
import { BookOpen, TrendingUp, TrendingDown, Minus, Clock } from "lucide-react";

export interface SubjectRow {
  subject_key: string;
  questions_attempted: number;
  questions_correct: number;
  accuracy: number;
  subtopics_covered: number;
  summaries_read: number;
  minutes_studied: number;
  last_studied_at: string | null;
  accuracy_recent: number;
  accuracy_previous: number;
}

const band = (acc: number, attempted: number) => {
  if (attempted === 0) return { label: "Not started", tone: "text-muted-foreground", bar: "bg-muted-foreground/40" };
  if (acc >= 80) return { label: "Strong", tone: "text-stat-green", bar: "bg-stat-green" };
  if (acc >= 60) return { label: "Solid", tone: "text-stat-blue", bar: "bg-stat-blue" };
  if (acc >= 40) return { label: "Shaky", tone: "text-stat-amber", bar: "bg-stat-amber" };
  return { label: "Needs work", tone: "text-destructive", bar: "bg-destructive" };
};

const totalSubtopics = (key: string) => {
  const s = subjects[key];
  if (!s) return 0;
  return s.topics.reduce((n, t) => n + t.subtopics.length, 0);
};

const SubjectBreakdown = ({ rows }: { rows: SubjectRow[] }) => {
  return (
    <div className="rounded-2xl border border-border/40 bg-card/80 p-5 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2">
        <div className="rounded-lg bg-primary/10 p-2">
          <BookOpen className="h-4 w-4 text-primary" strokeWidth={1.75} />
        </div>
        <div>
          <h3 className="font-heading font-semibold text-foreground">Subject Breakdown</h3>
          <p className="text-[11px] text-muted-foreground">Accuracy, syllabus coverage and time per subject</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No subject activity yet — practise a few questions to fill this in.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map((r, i) => {
            const subj = subjects[r.subject_key];
            const total = totalSubtopics(r.subject_key);
            const coverage = total > 0 ? Math.round((r.subtopics_covered / total) * 100) : 0;
            const b = band(r.accuracy, r.questions_attempted);
            const trend = r.accuracy_recent - r.accuracy_previous;
            const TrendIcon = trend > 2 ? TrendingUp : trend < -2 ? TrendingDown : Minus;
            const trendTone = trend > 2 ? "text-stat-green" : trend < -2 ? "text-destructive" : "text-muted-foreground";

            return (
              <motion.div
                key={r.subject_key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="rounded-xl bg-secondary/30 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl">{subj?.icon || "📚"}</span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {subj?.name || r.subject_key}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {r.questions_attempted > 0
                          ? `${r.questions_correct} of ${r.questions_attempted} correct`
                          : "No questions answered yet"}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-lg font-heading font-bold ${b.tone}`}>{r.accuracy}%</div>
                    <div className={`inline-flex items-center gap-1 text-[10px] font-semibold ${b.tone}`}>{b.label}</div>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <div>
                    <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                      <span>Accuracy</span>
                      <span className={`inline-flex items-center gap-1 ${trendTone}`}>
                        <TrendIcon className="h-3 w-3" />
                        {trend === 0 ? "steady" : `${trend > 0 ? "+" : ""}${trend}% recent`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <motion.div
                        className={`h-full rounded-full ${b.bar}`}
                        initial={{ width: 0 }}
                        animate={{ width: `${r.accuracy}%` }}
                        transition={{ duration: 0.7 }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                      <span>Syllabus covered</span>
                      <span>{r.subtopics_covered}{total ? `/${total}` : ""} subtopics · {coverage}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                        initial={{ width: 0 }}
                        animate={{ width: `${coverage}%` }}
                        transition={{ duration: 0.7 }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" strokeWidth={1.75} />
                    {Math.floor(r.minutes_studied / 60)}h {r.minutes_studied % 60}m studied
                  </span>
                  <span>{r.summaries_read} summaries read</span>
                  {r.last_studied_at && (
                    <span>last studied {new Date(r.last_studied_at).toLocaleDateString()}</span>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SubjectBreakdown;
