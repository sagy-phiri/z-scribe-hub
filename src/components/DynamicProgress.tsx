import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";

interface ProgressData {
  subject_key: string;
  total_attempted: number;
  total_correct: number;
  summaries_read: number;
}

const DynamicProgress = () => {
  const { user } = useAuth();
  const [progress, setProgress] = useState<ProgressData[]>([]);

  useEffect(() => {
    if (user) loadProgress();
  }, [user]);

  const loadProgress = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("student_progress")
      .select("subject_key, questions_attempted, questions_correct, summaries_read")
      .eq("user_id", user.id);

    if (data) {
      const grouped: Record<string, ProgressData> = {};
      data.forEach((row) => {
        if (!grouped[row.subject_key]) {
          grouped[row.subject_key] = {
            subject_key: row.subject_key,
            total_attempted: 0,
            total_correct: 0,
            summaries_read: 0,
          };
        }
        grouped[row.subject_key].total_attempted += row.questions_attempted;
        grouped[row.subject_key].total_correct += row.questions_correct;
        grouped[row.subject_key].summaries_read += row.summaries_read;
      });
      setProgress(Object.values(grouped));
    }
  };

  const COLORS = ["bg-stat-blue", "bg-stat-purple", "bg-accent", "bg-stat-amber", "bg-destructive"];

  const displayData = progress.length > 0
    ? progress.map((p, i) => {
        const subj = subjects[p.subject_key];
        const percent = p.total_attempted > 0
          ? Math.round((p.total_correct / p.total_attempted) * 100)
          : 0;
        return {
          name: subj?.name || p.subject_key,
          icon: subj?.icon || "📚",
          percent,
          colorClass: COLORS[i % COLORS.length],
          attempted: p.total_attempted,
          read: p.summaries_read,
        };
      })
    : [
        { name: "Mathematics", icon: "📐", percent: 0, colorClass: COLORS[0], attempted: 0, read: 0 },
        { name: "Biology", icon: "🧬", percent: 0, colorClass: COLORS[1], attempted: 0, read: 0 },
        { name: "Physics", icon: "⚛️", percent: 0, colorClass: COLORS[2], attempted: 0, read: 0 },
      ];

  return (
    <div className="bg-card p-6 rounded-xl shadow-sm border border-border">
      <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2 mb-5">
        📊 Your Progress
      </h3>
      <div className="space-y-5">
        {displayData.map((item) => (
          <div key={item.name}>
            <div className="flex justify-between mb-1.5">
              <span className="text-sm font-medium text-card-foreground">{item.icon} {item.name}</span>
              <span className="text-sm font-medium text-muted-foreground">
                {item.percent}% {item.attempted > 0 && `(${item.attempted} Qs)`}
              </span>
            </div>
            <div className="w-full bg-secondary rounded-full h-2.5">
              <div
                className={`${item.colorClass} h-2.5 rounded-full transition-all duration-700`}
                style={{ width: `${item.percent}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      {progress.length === 0 && (
        <p className="text-xs text-muted-foreground mt-3 text-center">Start studying to see your progress!</p>
      )}
    </div>
  );
};

export default DynamicProgress;
