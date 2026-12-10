import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";
import { Target, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface FocusItem {
  name: string;
  subjectIcon: string;
  score: number;
  attempted: number;
  priority: "high" | "medium" | "good";
}

const FocusAreas = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<FocusItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) loadFocusAreas();
  }, [user]);

  const loadFocusAreas = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("student_progress")
      .select("subject_key, subtopic, questions_attempted, questions_correct")
      .eq("user_id", user.id)
      .gt("questions_attempted", 0)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (data && data.length > 0) {
      const focusItems: FocusItem[] = data
        .map((row) => {
          const score = Math.round((row.questions_correct / row.questions_attempted) * 100);
          const subj = subjects[row.subject_key];
          return {
            name: row.subtopic,
            subjectIcon: subj?.icon || "📚",
            score,
            attempted: row.questions_attempted,
            priority: score < 60 ? "high" as const : score < 80 ? "medium" as const : "good" as const,
          };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, 5);
      setItems(focusItems);
    }
    setLoading(false);
  };

  const priorityConfig = {
    high: {
      label: "Needs Work",
      borderColor: "border-l-destructive",
      bgClass: "bg-destructive/5",
      textColor: "text-destructive",
      badgeBg: "bg-destructive/10",
      Icon: TrendingDown,
    },
    medium: {
      label: "Improving",
      borderColor: "border-l-stat-amber",
      bgClass: "bg-stat-amber/5",
      textColor: "text-stat-amber",
      badgeBg: "bg-stat-amber/10",
      Icon: Minus,
    },
    good: {
      label: "Strong",
      borderColor: "border-l-accent",
      bgClass: "bg-accent/5",
      textColor: "text-accent-ink",
      badgeBg: "bg-accent/10",
      Icon: TrendingUp,
    },
  };

  return (
    <div className="bg-card p-6 rounded-xl shadow-sm border border-border">
      <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2 mb-5">
        <Target className="h-5 w-5 text-primary" /> Focus Areas
      </h3>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-secondary/50 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-muted-foreground text-sm">Practice some questions to see your focus areas!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const config = priorityConfig[item.priority];
            return (
              <div key={item.name} className={`${config.bgClass} p-4 rounded-lg border-l-4 ${config.borderColor}`}>
                <div className="flex items-center justify-between">
                  <span className={`${config.textColor} font-medium text-sm flex items-center gap-1.5`}>
                    <span>{item.subjectIcon}</span> {item.name}
                  </span>
                  <span className={`px-2 py-0.5 text-xs font-medium ${config.textColor} ${config.badgeBg} rounded flex items-center gap-1`}>
                    <config.Icon className="h-3 w-3" />
                    {config.label}
                  </span>
                </div>
                <p className={`text-xs ${config.textColor} opacity-70 mt-1`}>
                  Score: {item.score}% • {item.attempted} questions attempted
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FocusAreas;
