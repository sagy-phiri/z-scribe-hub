import Seo from "@/components/Seo";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import LivingLayout from "@/components/LivingLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { Button } from "@/components/ui/button";
import {
  Activity,
  Users,
  Target,
  Download,
  AlertCircle,
  TrendingDown,
  CalendarDays,
} from "lucide-react";
import { subjects } from "@/data/subjects";

interface PilotStats {
  active_students: number;
  questions_attempted: number;
  average_score: number;
  weakest_topics: Array<{ subject_key: string; topic_id: string; accuracy: number }>;
  daily_activity: Array<{ day: string; attempts: number }>;
}

const StatTile = ({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: any;
  label: string;
  value: string | number;
  hint?: string;
}) => (
  <div className="rounded-2xl border border-border bg-card p-4">
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Icon className="h-4 w-4 text-primary" />
    </div>
    <div className="mt-2 text-2xl font-heading font-bold text-foreground">{value}</div>
    {hint && <div className="text-[11px] text-muted-foreground mt-1">{hint}</div>}
  </div>
);

const subjectName = (key: string) => subjects[key]?.name || key;
const topicName = (subjectKey: string, topicId: string) =>
  subjects[subjectKey]?.topics.find((t) => t.id === topicId)?.name || topicId;

const Pilot = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [stats, setStats] = useState<PilotStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const allowed = profile?.pilot_mode === true || profile?.school_name?.toLowerCase().includes("t'sakholo");
  const school = profile?.school_name || null;

  useEffect(() => {
    if (!user || !allowed) {
      setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc("get_pilot_stats" as any, { school });
        if (error) throw error;
        setStats(data as unknown as PilotStats);
      } catch (e: any) {
        setError(e.message || "Failed to load pilot stats.");
      } finally {
        setLoading(false);
      }
    })();
  }, [user, allowed, school]);

  const dailyMax = useMemo(
    () => Math.max(1, ...((stats?.daily_activity || []).map((d) => d.attempts))),
    [stats]
  );

  const exportCsv = () => {
    if (!stats) return;
    const rows: string[] = [];
    rows.push("Section,Field,Value");
    rows.push(`Summary,Active students (7d),${stats.active_students}`);
    rows.push(`Summary,Questions attempted,${stats.questions_attempted}`);
    rows.push(`Summary,Average score (%),${stats.average_score}`);
    rows.push("");
    rows.push("Weakest Topics,Subject,Topic,Accuracy (%)");
    (stats.weakest_topics || []).forEach((t) =>
      rows.push(`Weakest,${subjectName(t.subject_key)},${topicName(t.subject_key, t.topic_id)},${t.accuracy ?? 0}`)
    );
    rows.push("");
    rows.push("Daily Activity,Date,Attempts");
    (stats.daily_activity || []).forEach((d) => rows.push(`Daily,${d.day},${d.attempts}`));

    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pilot-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!allowed) {
    return (
      <LivingLayout>
        <div className="max-w-md mx-auto py-12 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto" />
          <h2 className="text-xl font-heading font-bold">Pilot dashboard</h2>
          <p className="text-sm text-muted-foreground">
            This dashboard is only for pilot schools. If you're a pilot teacher, ask the Z-Scribe team to
            enable pilot mode on your account.
          </p>
        </div>
      </LivingLayout>
    );
  }

  return (
    <LivingLayout>
      <Seo title="Study Pilot — Your Next Best Move | Z-Scribe" description="Z-Scribe Pilot picks what to study next based on your LGCSE mastery and goals." path="/pilot" />
      <div className="max-w-5xl mx-auto space-y-5">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-heading font-bold text-foreground">Pilot dashboard</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {school ? `Showing data for ${school}` : "Showing data for all pilot students"}
              </p>
            </div>
            <Button onClick={exportCsv} disabled={!stats} variant="outline" size="sm" className="gap-1.5">
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        </motion.div>

        {loading && (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Loading pilot stats…
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {stats && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <StatTile icon={Users} label="Active students" value={stats.active_students} hint="Last 7 days" />
              <StatTile icon={Activity} label="Questions attempted" value={stats.questions_attempted} hint="All time (pilot)" />
              <StatTile icon={Target} label="Average score" value={`${stats.average_score}%`} hint="Across all answers" />
            </div>

            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingDown className="h-4 w-4 text-destructive" />
                <h3 className="text-sm font-heading font-bold text-foreground">Weakest topics</h3>
              </div>
              {stats.weakest_topics?.length ? (
                <div className="space-y-2">
                  {stats.weakest_topics.map((t, i) => (
                    <div
                      key={`${t.subject_key}-${t.topic_id}-${i}`}
                      className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {topicName(t.subject_key, t.topic_id)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{subjectName(t.subject_key)}</p>
                      </div>
                      <span className="text-xs font-bold text-destructive">{t.accuracy ?? 0}%</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Not enough attempts yet to identify weak topics.</p>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 mb-3">
                <CalendarDays className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-heading font-bold text-foreground">Daily activity (last 14 days)</h3>
              </div>
              {stats.daily_activity?.length ? (
                <div className="flex items-end gap-1.5 h-32">
                  {stats.daily_activity.map((d) => (
                    <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className="w-full rounded-t-md bg-primary/70"
                        style={{ height: `${(d.attempts / dailyMax) * 100}%`, minHeight: 4 }}
                        title={`${d.day}: ${d.attempts} attempts`}
                      />
                      <span className="text-[9px] text-muted-foreground">{d.day.slice(5)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No activity recorded in the last 14 days.</p>
              )}
            </section>
          </>
        )}
      </div>
    </LivingLayout>
  );
};

export default Pilot;
