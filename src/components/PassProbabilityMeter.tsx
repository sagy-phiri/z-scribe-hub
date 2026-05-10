import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { subjects } from "@/data/subjects";
import { Target, ChevronRight, Sparkles } from "lucide-react";

interface Row {
  subject_key: string;
  percentage: number;
  predicted_grade: string;
}

const gradeColor = (g: string) =>
  g === "A" ? "text-stat-green" : g === "B" ? "text-stat-blue" :
  g === "C" ? "text-primary" : g === "D" ? "text-stat-amber" : "text-destructive";

const PassProbabilityMeter = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (user) load(); }, [user]);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("exam_attempts")
      .select("subject_key, percentage, predicted_grade, submitted_at")
      .eq("user_id", user.id)
      .eq("status", "graded")
      .order("submitted_at", { ascending: false });

    const latest: Record<string, Row> = {};
    (data || []).forEach((r: any) => {
      if (!latest[r.subject_key]) latest[r.subject_key] = { subject_key: r.subject_key, percentage: r.percentage, predicted_grade: r.predicted_grade };
    });
    setRows(Object.values(latest));
    setLoading(false);
  };

  const eligible = (profile?.selected_subjects?.length ? profile.selected_subjects : Object.keys(subjects)) as string[];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="bg-card/80 backdrop-blur-xl rounded-2xl p-4 border border-border/30">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="bg-primary/15 rounded-lg p-1.5"><Target className="h-4 w-4 text-primary" /></div>
          <div>
            <h3 className="text-sm font-heading font-bold">Pass Probability</h3>
            <p className="text-[10px] text-muted-foreground">If exams were today…</p>
          </div>
        </div>
        <button onClick={() => navigate("/exam")} className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all">
          Take Exam <ChevronRight className="h-3 w-3" />
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">{[0,1,2].map(i => <div key={i} className="h-10 bg-secondary/40 rounded-lg animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        <button onClick={() => navigate("/exam")}
          className="w-full p-4 rounded-xl bg-gradient-to-br from-primary/10 to-accent/10 border border-primary/20 text-center hover:from-primary/15 hover:to-accent/15 transition-all">
          <Sparkles className="h-5 w-5 text-primary mx-auto mb-1" />
          <div className="text-sm font-bold">Take your first mock exam</div>
          <div className="text-[10px] text-muted-foreground">Get your predicted LGCSE grade in ~60 min</div>
        </button>
      ) : (
        <div className="space-y-2">
          {eligible.slice(0, 4).map((k) => {
            const r = rows.find(x => x.subject_key === k);
            const s = subjects[k as keyof typeof subjects];
            if (!s) return null;
            return (
              <button key={k} onClick={() => navigate(`/exam?subject=${k}`)}
                className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-secondary/40 transition-colors text-left">
                <div className="text-xl">{s.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{s.name}</div>
                  {r ? (
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden mt-1">
                      <div className={`h-full rounded-full bg-gradient-to-r ${r.predicted_grade === "U" ? "from-destructive to-destructive" : "from-primary to-accent"}`} style={{ width: `${r.percentage}%` }} />
                    </div>
                  ) : (
                    <div className="text-[10px] text-muted-foreground">No attempts yet</div>
                  )}
                </div>
                <div className={`text-2xl font-heading font-bold w-8 text-center ${r ? gradeColor(r.predicted_grade) : "text-muted-foreground/40"}`}>
                  {r?.predicted_grade || "—"}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

export default PassProbabilityMeter;
