import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Target, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

type Rec = {
  assessment_id: string;
  subject: string;
  topic: string;
  subtopic: string;
  title: string;
  difficulty: string;
  total_marks: number;
  user_mastery: number | null;
  reason: string;
};

const diffTone: Record<string, string> = {
  easy: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  medium: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  hard: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export default function NextBestAssessments() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [recs, setRecs] = useState<Rec[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.rpc("get_next_best_assessments", {
        p_user_id: user.id,
        p_subject: null,
        p_limit: 5,
      });
      setRecs((data as Rec[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  return (
    <Card className="p-5 rounded-2xl bg-card/70 backdrop-blur-md border-border/50 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-accent/10 rounded-lg p-2">
          <Target className="h-4 w-4 text-accent" />
        </div>
        <h3 className="font-heading font-semibold text-foreground">Next Best For You</h3>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Curating your queue…</div>
      ) : recs.length === 0 ? (
        <div className="text-sm text-muted-foreground">
          No fresh assessments available right now — the Examiner Engine is generating more.
        </div>
      ) : (
        <div className="space-y-2.5">
          {recs.map((r, i) => (
            <motion.button
              key={r.assessment_id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => nav(`/subjects?assessment=${r.assessment_id}`)}
              className="w-full text-left p-3 rounded-xl border border-border/50 hover:border-primary/50 hover:bg-primary/5 transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-foreground truncate">{r.title || r.subtopic}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {r.subject} · {r.topic}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0 mt-0.5" />
              </div>
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <Badge variant="secondary" className={`text-[10px] ${diffTone[r.difficulty] ?? ""}`}>
                  {r.difficulty}
                </Badge>
                <Badge variant="outline" className="text-[10px]">
                  {r.total_marks} marks
                </Badge>
                <span className="text-[10px] text-muted-foreground ml-auto italic">{r.reason}</span>
              </div>
            </motion.button>
          ))}
        </div>
      )}
    </Card>
  );
}
