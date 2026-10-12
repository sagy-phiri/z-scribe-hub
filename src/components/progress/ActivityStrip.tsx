import { motion } from "framer-motion";
import { CalendarDays } from "lucide-react";

export interface ActivityDay {
  day: string;
  questions: number;
  correct: number;
  minutes: number;
}

const ActivityStrip = ({ days }: { days: ActivityDay[] }) => {
  const max = Math.max(1, ...days.map((d) => d.questions + Math.round(d.minutes / 5)));
  const activeDays = days.filter((d) => d.questions > 0 || d.minutes > 0).length;
  const totalMinutes = days.reduce((s, d) => s + d.minutes, 0);

  return (
    <div className="rounded-2xl border border-border/40 bg-card/80 p-5 backdrop-blur-xl">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-stat-blue/10 p-2">
            <CalendarDays className="h-4 w-4 text-stat-blue" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-heading font-semibold text-foreground">Last {days.length} Days</h3>
            <p className="text-[11px] text-muted-foreground">
              Studied on {activeDays} of {days.length} days · {Math.floor(totalMinutes / 60)}h {totalMinutes % 60}m total
            </p>
          </div>
        </div>
      </div>

      {(() => {
        const W = 600, H = 160, P = 12;
        const n = Math.max(1, days.length - 1);
        const x = (i: number) => P + (i / n) * (W - 2 * P);
        const yQ = (v: number) => H - P - (v / max) * (H - 2 * P);
        const yA = (v: number) => H - P - (v / 100) * (H - 2 * P);
        const qPts = days.map((d, i) => [x(i), yQ(d.questions + Math.round(d.minutes / 5))] as const);
        const qPath = qPts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
        const area = `${qPath} L${x(days.length - 1)},${H - P} L${x(0)},${H - P} Z`;
        const aPts = days.map((d, i) => (d.questions > 0 ? ([x(i), yA((d.correct / d.questions) * 100)] as const) : null));
        const aPath = aPts.filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p![0]},${p![1]}`).join(" ");
        return (
          <div>
            <div className="mb-2 flex gap-4 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="h-0.5 w-4 rounded bg-primary" />Activity</span>
              <span className="inline-flex items-center gap-1"><span className="h-0.5 w-4 rounded bg-stat-green" />Accuracy %</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="actFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" className="[stop-color:hsl(var(--primary))]" stopOpacity="0.35" />
                  <stop offset="100%" className="[stop-color:hsl(var(--primary))]" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((g) => (
                <line key={g} x1={P} x2={W - P} y1={P + g * (H - 2 * P)} y2={P + g * (H - 2 * P)}
                  className="stroke-border" strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              ))}
              {days.length > 1 && (
                <>
                  <motion.path d={area} fill="url(#actFill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />
                  <motion.path d={qPath} fill="none" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
                  {aPath && (
                    <motion.path d={aPath} fill="none" className="stroke-stat-green" strokeWidth="2" strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} />
                  )}
                </>
              )}
            </svg>
            <div className="mt-1 flex justify-between">
              {days.map((d) => (
                <span key={d.day} className="flex-1 text-center text-[9px] text-muted-foreground"
                  title={`${d.day}: ${d.questions} questions · ${d.minutes} min`}>
                  {new Date(d.day + "T00:00:00").toLocaleDateString(undefined, { weekday: "narrow" })}
                </span>
              ))}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default ActivityStrip;
