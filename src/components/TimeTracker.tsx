import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";

const TimeTracker = () => {
  const { user } = useAuth();
  const [activeSubject, setActiveSubject] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [todayTotals, setTodayTotals] = useState<Record<string, number>>({});
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (user) loadTodayTotals();
  }, [user]);

  useEffect(() => {
    if (activeSubject) {
      intervalRef.current = window.setInterval(() => {
        setElapsed((p) => p + 1);
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [activeSubject]);

  const loadTodayTotals = async () => {
    if (!user) return;
    const today = new Date().toISOString().split("T")[0];
    const { data } = await supabase
      .from("time_tracking")
      .select("subject_key, duration_seconds")
      .eq("user_id", user.id)
      .eq("tracked_date", today);
    if (data) {
      const totals: Record<string, number> = {};
      data.forEach((r) => { totals[r.subject_key] = (totals[r.subject_key] || 0) + r.duration_seconds; });
      setTodayTotals(totals);
    }
  };

  const toggleTracking = async (subjectKey: string) => {
    if (activeSubject === subjectKey) {
      // Stop tracking, save
      if (user && elapsed > 0) {
        const today = new Date().toISOString().split("T")[0];
        const { data: existing } = await supabase
          .from("time_tracking")
          .select("id, duration_seconds")
          .eq("user_id", user.id)
          .eq("subject_key", subjectKey)
          .eq("tracked_date", today)
          .maybeSingle();

        if (existing) {
          await supabase
            .from("time_tracking")
            .update({ duration_seconds: existing.duration_seconds + elapsed })
            .eq("id", existing.id);
        } else {
          await supabase.from("time_tracking").insert({
            user_id: user.id,
            subject_key: subjectKey,
            duration_seconds: elapsed,
            tracked_date: today,
          });
        }
      }
      setActiveSubject(null);
      setElapsed(0);
      loadTodayTotals();
    } else {
      setActiveSubject(subjectKey);
      setElapsed(0);
    }
  };

  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  const topSubjects = Object.entries(subjects).slice(0, 5);

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-6">
      <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2 mb-4">
        ⏱️ Time Tracker
      </h3>
      <div className="space-y-2">
        {topSubjects.map(([key, subj]) => (
          <div key={key} className="flex items-center justify-between">
            <div className="flex items-center gap-2 flex-1">
              <span className="text-sm">{subj.icon}</span>
              <span className="text-sm text-card-foreground">{subj.name}</span>
              {todayTotals[key] && (
                <span className="text-xs text-muted-foreground">({formatTime(todayTotals[key])} today)</span>
              )}
            </div>
            <button
              onClick={() => toggleTracking(key)}
              className={`px-3 py-1 text-xs font-medium rounded-full transition-colors ${
                activeSubject === key
                  ? "bg-destructive text-destructive-foreground animate-pulse"
                  : "bg-primary/10 text-primary hover:bg-primary/20"
              }`}
            >
              {activeSubject === key ? `⏹ ${formatTime(elapsed)}` : "▶ Start"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TimeTracker;
