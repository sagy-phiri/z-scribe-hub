import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Brain, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";

type Row = {
  subject: string;
  topic: string;
  subtopic: string;
  attempts: number;
  avg_percent: number;
  mastery: number;
  last_attempt_at: string;
};

const masteryTone = (m: number) => {
  if (m >= 0.75) return { label: "Strong", color: "text-stat-green", bar: "bg-stat-green" };
  if (m >= 0.5) return { label: "Building", color: "text-stat-amber", bar: "bg-stat-amber" };
  return { label: "Weak", color: "text-destructive", bar: "bg-destructive" };
};

export default function StudentMastery() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.rpc("get_student_mastery", {
        p_user_id: user.id,
        p_subject: null,
      });
      setRows((data as Row[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  return (
    <Card className="p-5 rounded-2xl bg-card/70 backdrop-blur-md border-border/50 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-primary/10 rounded-lg p-2">
          <Brain className="h-4 w-4 text-primary" />
        </div>
        <h3 className="font-heading font-semibold text-foreground">Your Mastery</h3>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="text-sm text-muted-foreground flex items-center gap-2">
          <TrendingUp className="h-4 w-4" />
          Attempt an assessment to unlock personal mastery insights.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.slice(0, 8).map((r, i) => {
            const tone = masteryTone(Number(r.mastery));
            return (
              <motion.div
                key={`${r.subject}-${r.topic}-${r.subtopic}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="space-y-1"
              >
                <div className="flex justify-between text-xs">
                  <div className="truncate pr-2">
                    <span className="font-medium text-foreground">{r.subtopic}</span>
                    <span className="text-muted-foreground"> · {r.subject}</span>
                  </div>
                  <span className={`font-semibold ${tone.color}`}>
                    {Math.round(Number(r.mastery) * 100)}% · {tone.label}
                  </span>
                </div>
                <Progress value={Number(r.mastery) * 100} className="h-1.5" />
                <div className="text-[10px] text-muted-foreground">
                  {r.attempts} attempt{r.attempts === 1 ? "" : "s"} · avg {Math.round(Number(r.avg_percent))}%
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
