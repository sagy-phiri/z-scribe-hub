import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { subjects } from "@/data/subjects";
import ZScribeLogo from "@/components/ZScribeLogo";
import BottomNav from "@/components/BottomNav";
import {
  Bell,
  Target,
  XCircle,
  ShieldCheck,
  Flame,
  CheckCircle2,
  Trophy,
  Star,
  Play,
  ChevronRight,
  Leaf,
  Calculator,
  FileText,
  Atom,
  FlaskConical,
  Globe,
  BookOpen,
  Settings as SettingsIcon,
} from "lucide-react";

const subjectIconMap: Record<string, { icon: any; tint: string; bg: string }> = {
  biology: { icon: Leaf, tint: "text-emerald-500", bg: "bg-emerald-500/10" },
  mathematics: { icon: Calculator, tint: "text-blue-500", bg: "bg-blue-500/10" },
  english: { icon: FileText, tint: "text-orange-500", bg: "bg-orange-500/10" },
  physics: { icon: Atom, tint: "text-violet-500", bg: "bg-violet-500/10" },
  chemistry: { icon: FlaskConical, tint: "text-cyan-500", bg: "bg-cyan-500/10" },
  geography: { icon: Globe, tint: "text-teal-500", bg: "bg-teal-500/10" },
};

const fallbackSubjectIcon = { icon: BookOpen, tint: "text-primary", bg: "bg-primary/10" };

const Index = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, needsOnboarding } = useProfile();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    streak: 0,
    correct: 0,
    topicsMastered: 0,
    xp: 0,
  });
  const [progressBySubject, setProgressBySubject] = useState<
    { key: string; name: string; pct: number; topic: string }[]
  >([]);
  const [mission, setMission] = useState<{ subjectKey: string; topic: string; readiness: number } | null>(null);
  const [recentMistake, setRecentMistake] = useState<{ topic: string; marks: number; keyword?: string } | null>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user && needsOnboarding) navigate("/onboarding");
    if (user && profile && !needsOnboarding) loadData();
  }, [user, profile, needsOnboarding]);

  const loadData = async () => {
    if (!user) return;
    const selectedKeys: string[] = profile?.selected_subjects || [];

    const { data: progress } = await supabase
      .from("student_progress")
      .select("subject_key, topic_id, subtopic, questions_correct, questions_attempted")
      .eq("user_id", user.id);

    const prog = (progress || []) as any[];
    const correct = prog.reduce((s, p) => s + (p.questions_correct || 0), 0);
    const topicsMastered = prog.filter(
      (p) => (p.questions_attempted || 0) > 0 && (p.questions_correct || 0) / Math.max(p.questions_attempted, 1) >= 0.8
    ).length;
    const xp = correct * 10;

    // Streak via time_tracking
    const { data: timeData } = await supabase
      .from("time_tracking")
      .select("tracked_date")
      .eq("user_id", user.id)
      .order("tracked_date", { ascending: false })
      .limit(30);
    let streak = 0;
    if (timeData) {
      const today = new Date();
      for (let i = 0; i < 30; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];
        if (timeData.some((t) => t.tracked_date === dateStr)) streak++;
        else if (i > 0) break;
      }
    }
    setStats({ streak, correct, topicsMastered, xp });

    // Per-subject progress
    const subjectEntries =
      selectedKeys.length > 0
        ? Object.entries(subjects).filter(([k]) => selectedKeys.includes(k))
        : Object.entries(subjects).slice(0, 4);

    const items = subjectEntries.map(([key, s]) => {
      const subjProg = prog.filter((p) => p.subject_key === key);
      const totalSubtopics = s.topics.reduce((sum, t) => sum + t.subtopics.length, 0);
      const studied = new Set(subjProg.map((p) => p.subtopic)).size;
      const pct = totalSubtopics ? Math.round((studied / totalSubtopics) * 100) : 0;
      const lastTopicId = subjProg[subjProg.length - 1]?.topic_id;
      const lastTopic = s.topics.find((t) => t.id === lastTopicId)?.name || s.topics[0]?.name || "Get started";
      return { key, name: s.name, pct, topic: lastTopic };
    });
    setProgressBySubject(items);

    // Today's mission — pick subject with lowest progress
    if (items.length) {
      const weakest = [...items].sort((a, b) => a.pct - b.pct)[0];
      setMission({ subjectKey: weakest.key, topic: weakest.topic, readiness: weakest.pct });
    }

    // Recent mistake — most recent answer_history with low score
    const { data: hist } = await supabase
      .from("answer_history")
      .select("subject, topic, points_awarded, max_points, ai_feedback")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    const wrong = (hist || []).find((h: any) => (h.points_awarded || 0) < (h.max_points || 1));
    if (wrong) {
      setRecentMistake({
        topic: (wrong as any).topic || (wrong as any).subject || "Recent question",
        marks: ((wrong as any).max_points || 1) - ((wrong as any).points_awarded || 0),
        keyword: (wrong as any).ai_feedback?.match?.(/keyword "([^"]+)"/)?.[1],
      });
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center gap-4">
        <ZScribeLogo size={56} />
      </div>
    );
  }
  if (!user) return null;

  const firstName = profile?.full_name?.split(" ")[0] || "Student";
  const readiness = mission?.readiness ?? 0;
  const dash = 2 * Math.PI * 34; // r=34
  const dashOffset = dash * (1 - readiness / 100);

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="max-w-xl mx-auto px-4 pt-4 space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZScribeLogo size={36} />
            <div className="leading-tight">
              <p className="text-[15px] font-heading font-bold text-foreground">Z-Scribe-Study-Hub</p>
              <p className="text-[11px] text-emerald-500 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="relative h-10 w-10 rounded-full bg-secondary/70 flex items-center justify-center hover:bg-secondary transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-[18px] w-[18px] text-foreground" strokeWidth={1.75} />
              <span className="absolute top-1 right-1 h-4 min-w-4 px-1 rounded-full bg-primary text-[9px] font-bold text-primary-foreground flex items-center justify-center">
                3
              </span>
            </button>
            <button
              onClick={() => navigate("/settings")}
              className="h-10 w-10 rounded-full overflow-hidden border-2 border-primary/40 bg-gradient-to-br from-primary/30 to-accent/30 flex items-center justify-center"
              aria-label="Profile"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-sm font-bold text-foreground">{firstName[0]}</span>
              )}
            </button>
          </div>
        </header>

        {/* Greeting */}
        <section className="pt-1">
          <h1 className="text-[28px] leading-tight font-heading font-bold text-foreground">
            Hey, {firstName} <span className="inline-block animate-float">👋</span>
          </h1>
          <p className="text-[13px] text-muted-foreground italic mt-1">
            "Read the summary. Try the question. <br />
            Check the mistake. <span className="text-primary font-semibold not-italic">Repeat the win.</span>"
          </p>
        </section>

        {/* Today's Mission */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl overflow-hidden border border-border bg-card shadow-sm"
        >
          <div className="flex items-center justify-between px-4 pt-4">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-foreground">Today's Mission</span>
            </div>
            <span className="text-[10px] font-medium text-muted-foreground bg-secondary px-2 py-1 rounded-md">
              Form 5 · LGCSE
            </span>
          </div>
          <div className="px-4 pt-3 pb-4 flex items-center gap-4">
            {/* Readiness ring */}
            <div className="relative h-20 w-20 shrink-0">
              <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
                <circle cx="40" cy="40" r="34" className="stroke-secondary" strokeWidth="7" fill="none" />
                <circle
                  cx="40"
                  cy="40"
                  r="34"
                  className="stroke-primary"
                  strokeWidth="7"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={dash}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 0.8s ease" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[18px] font-heading font-bold text-foreground leading-none">{readiness}%</span>
                <span className="text-[8px] text-muted-foreground mt-0.5">Exam ready</span>
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <span className="inline-block text-[10px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-md mb-1">
                Recommended for you
              </span>
              <p className="font-heading font-bold text-foreground text-[15px] leading-snug truncate">
                {mission ? `${subjects[mission.subjectKey]?.name} · ${mission.topic}` : "Pick a subject to start"}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                Chosen because this is where you can gain marks fastest.
              </p>
            </div>
          </div>
          <button
            onClick={() => mission && navigate(`/subjects`)}
            className="flex items-center justify-center gap-2 w-[calc(100%-2rem)] mx-4 mb-4 py-2.5 rounded-xl bg-foreground text-background font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            <Play className="h-4 w-4 fill-current" strokeWidth={0} />
            Resume mission
          </button>
        </motion.section>

        {/* Mistake + Streak */}
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border bg-card p-3.5">
            <div className="flex items-center gap-1.5 mb-1.5">
              <XCircle className="h-4 w-4 text-red-500" strokeWidth={1.75} />
              <span className="text-[12px] font-semibold text-foreground">Recent mistake</span>
            </div>
            {recentMistake ? (
              <>
                <p className="text-[11px] text-foreground font-medium leading-snug">{recentMistake.topic}</p>
                <p className="text-[11px] text-red-500 font-semibold mt-1">You lost {recentMistake.marks} marks</p>
                <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                  {recentMistake.keyword
                    ? `Missed keyword "${recentMistake.keyword}".`
                    : "Review the feedback to recover marks."}
                </p>
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground leading-snug">
                No mistakes yet — practise a question to get personalised feedback.
              </p>
            )}
            <button
              onClick={() => navigate("/subjects")}
              className="mt-2 text-[11px] font-semibold text-red-500 inline-flex items-center gap-1"
            >
              Practice again <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <div className="rounded-2xl border border-border bg-card p-3.5">
            <div className="flex items-center gap-1.5 mb-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500" strokeWidth={1.75} />
              <span className="text-[12px] font-semibold text-foreground">Win streak</span>
            </div>
            <p className="text-[11px] text-foreground font-medium leading-snug">
              {stats.streak > 0 ? `Great job! ${stats.streak}-day streak` : "Start your streak today"}
            </p>
            <p className="text-[10px] text-muted-foreground leading-snug mt-1">
              You've answered <span className="text-foreground font-semibold">{stats.correct}</span> questions correctly.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-emerald-500">Keep it going! 🎉</p>
          </div>
        </section>

        {/* Stat grid */}
        <section className="grid grid-cols-4 gap-2.5">
          {[
            { icon: Flame, value: stats.streak, label: "Day streak", tint: "text-orange-500" },
            { icon: CheckCircle2, value: stats.correct, label: "Questions corrected", tint: "text-primary" },
            { icon: Trophy, value: stats.topicsMastered, label: "Topics mastered", tint: "text-amber-500" },
            { icon: Star, value: stats.xp.toLocaleString(), label: "Total XP", tint: "text-blue-500" },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-border bg-card p-2.5 text-center">
              <s.icon className={`h-5 w-5 mx-auto mb-1 ${s.tint}`} strokeWidth={1.75} />
              <p className="text-[17px] font-heading font-bold text-foreground leading-none">{s.value}</p>
              <p className="text-[9px] text-muted-foreground mt-1 leading-tight">{s.label}</p>
            </div>
          ))}
        </section>

        {/* Continue learning */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-[15px] font-heading font-bold text-foreground">Continue learning</h2>
            <button
              onClick={() => navigate("/subjects")}
              className="text-[11px] font-semibold text-primary"
            >
              See all
            </button>
          </div>
          <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
            {progressBySubject.length === 0 && (
              <div className="p-4 text-center text-[12px] text-muted-foreground">
                Pick subjects in Settings to start learning.
              </div>
            )}
            {progressBySubject.map((s) => {
              const meta = subjectIconMap[s.key] || fallbackSubjectIcon;
              const Icon = meta.icon;
              return (
                <button
                  key={s.key}
                  onClick={() => navigate("/subjects")}
                  className="w-full flex items-center gap-3 p-3 hover:bg-secondary/40 transition-colors text-left"
                >
                  <div className={`h-10 w-10 rounded-xl ${meta.bg} flex items-center justify-center shrink-0`}>
                    <Icon className={`h-5 w-5 ${meta.tint}`} strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold text-foreground text-[13px] truncate">{s.name}</p>
                      <span className="text-[11px] font-semibold text-foreground tabular-nums">{s.pct}%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all"
                        style={{ width: `${s.pct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1 truncate">{s.topic}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Settings shortcut */}
        <button
          onClick={() => navigate("/settings")}
          className="w-full flex items-center justify-center gap-2 text-[12px] text-muted-foreground py-2 hover:text-foreground transition-colors"
        >
          <SettingsIcon className="h-4 w-4" strokeWidth={1.75} />
          Open profile & settings
        </button>
      </div>

      <BottomNav />
    </div>
  );
};

export default Index;
