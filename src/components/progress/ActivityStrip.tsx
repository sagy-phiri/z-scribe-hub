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

      <div className="flex items-end justify-between gap-1">
        {days.map((d, i) => {
          const weight = d.questions + Math.round(d.minutes / 5);
          const h = weight === 0 ? 6 : Math.max(10, Math.round((weight / max) * 72));
          return (
            <div key={d.day} className="group flex flex-1 flex-col items-center gap-1">
              <motion.div
                initial={{ height: 4 }}
                animate={{ height: h }}
                transition={{ delay: i * 0.03, duration: 0.4 }}
                className={`w-full rounded-md ${weight === 0 ? "bg-secondary" : "bg-gradient-to-t from-primary/50 to-primary"}`}
                title={`${d.day}: ${d.questions} questions · ${d.minutes} min`}
              />
              <span className="text-[9px] text-muted-foreground">
                {new Date(d.day + "T00:00:00").toLocaleDateString(undefined, { weekday: "narrow" })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ActivityStrip;
