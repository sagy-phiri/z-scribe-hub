import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Overview } from "@/components/progress/ReadinessCard";
import type { ActivityDay } from "@/components/progress/ActivityStrip";
import type { SubjectRow } from "@/components/progress/SubjectBreakdown";

const EMPTY: Overview = {
  questions_attempted: 0,
  questions_correct: 0,
  accuracy: 0,
  assessment_average: 0,
  subtopics_touched: 0,
  minutes_studied: 0,
  minutes_7d: 0,
  minutes_prev_7d: 0,
  questions_7d: 0,
  questions_prev_7d: 0,
  current_streak: 0,
  longest_streak: 0,
  readiness: 0,
  readiness_band: "Getting started",
};

export const useProgressData = (days = 14) => {
  const { user } = useAuth();
  const [overview, setOverview] = useState<Overview>(EMPTY);
  const [activity, setActivity] = useState<ActivityDay[]>([]);
  const [subjectRows, setSubjectRows] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const client = supabase as any;
    const [o, a, s] = await Promise.all([
      client.rpc("get_progress_overview"),
      client.rpc("get_activity_series", { p_days: days }),
      client.rpc("get_subject_progress"),
    ]);

    if (o.error || a.error || s.error) {
      setError("We couldn't load your progress right now. Pull to refresh or try again in a moment.");
    }

    setOverview({ ...EMPTY, ...(o.data || {}) });
    setActivity((a.data as ActivityDay[]) || []);
    setSubjectRows(
      ((s.data as SubjectRow[]) || []).filter((r) => !!r.subject_key)
    );
    setLoading(false);
  };

  useEffect(() => {
    if (user) load();
    else setLoading(false);
  }, [user, days]);

  return { overview, activity, subjectRows, loading, error, refetch: load };
};
