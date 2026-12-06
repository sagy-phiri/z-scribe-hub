import Seo from "@/components/Seo";
import { useEffect, useMemo, useState } from "react";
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
  Flame,
  CheckCircle2,
  Trophy,
  Star,
  Play,
  ChevronRight,
  Sparkles,
  Camera,
  Crosshair,
  Quote as QuoteIcon,
  Leaf,
  Calculator,
  FileText,
  Atom,
  FlaskConical,
  Globe,
  BookOpen,
  ShieldCheck,
} from "lucide-react";

const subjectIconMap: Record<string, { icon: any; tint: string; bg: string }> = {
  biology: { icon: Leaf, tint: "text-emerald-600", bg: "bg-emerald-50" },
  mathematics: { icon: Calculator, tint: "text-blue-600", bg: "bg-blue-50" },
  english: { icon: FileText, tint: "text-orange-600", bg: "bg-orange-50" },
  physics: { icon: Atom, tint: "text-violet-600", bg: "bg-violet-50" },
  chemistry: { icon: FlaskConical, tint: "text-cyan-600", bg: "bg-cyan-50" },
  geography: { icon: Globe, tint: "text-teal-600", bg: "bg-teal-50" },
};
const fallbackSubjectIcon = { icon: BookOpen, tint: "text-blue-600", bg: "bg-blue-50" };

type Quote = { quote: string; author: string };

const Index = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, needsOnboarding } = useProfile();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ streak: 0, correct: 0, topicsMastered: 0, xp: 0 });
  const [progressBySubject, setProgressBySubject] = useState<
    { key: string; name: string; pct: number; topic: string }[]
  >([]);
  const [mission, setMission] = useState<{
    subjectKey: string;
    subjectName: string;
    topic: string;
    readiness: number;
    reason: string;
  } | null>(null);
  const [recentMistake, setRecentMistake] = useState<{
    subject: string;
    topic: string;
    marks: number;
    keyword?: string;
  } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user && needsOnboarding) navigate("/onboarding");
    if (user && profile && !needsOnboarding) loadData();
  }, [user, profile, needsOnboarding]);

  useEffect(() => {
    loadQuote();
  }, []);

  const loadQuote = async () => {
    const { data } = await (supabase.from("daily_quotes") as any).select("quote, author, featured_on").order("created_at");
    const picked = data?.find((q: any) => q.featured_on === new Date().toISOString().slice(0, 10));
    if (picked) { setQuote(picked as Quote); return; }
    if (data && data.length) {
      // Deterministic per day so it rotates daily but stays stable through the day
      const dayIndex = Math.floor(Date.now() / 86400000);
      setQuote(data[dayIndex % data.length] as Quote);
    }
  };

  const loadData = async () => {
    if (!user) return;
    const selectedKeys: string[] = profile?.selected_subjects || [];

    const { data: progress } = await supabase
      .from("student_progress")
      .select("subject_key, topic_id, subtopic, questions_correct, questions_attempted, last_studied_at")
      .eq("user_id", user.id);

    const prog = (progress || []) as any[];
    const correct = prog.reduce((s, p) => s + (p.questions_correct || 0), 0);
    const topicsMastered = prog.filter(
      (p) =>
        (p.questions_attempted || 0) > 0 &&
        (p.questions_correct || 0) / Math.max(p.questions_attempted, 1) >= 0.8,
    ).length;
    const xp = correct * 10;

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
      const lastTopic =
        s.topics.find((t) => t.id === lastTopicId)?.name || s.topics[0]?.name || "Get started";
      return { key, name: s.name, pct, topic: lastTopic };
    });
    setProgressBySubject(items);

    const { data: hist } = await supabase
      .from("answer_history")
      .select("is_correct, feedback, points_awarded, question_id, created_at")
      .eq("user_id", user.id)
      .eq("is_correct", false)
      .order("created_at", { ascending: false })
      .limit(1);

    let mistakeSubjectKey: string | undefined;
    if (hist && hist[0]) {
      const h: any = hist[0];
      // answer_history has no subject/topic columns — derive them from the question
      const { data: qRow } = await supabase
        .from("zscribe_questions")
        .select("subject, topic")
        .eq("id", h.question_id)
        .maybeSingle();
      const qSubject = (qRow?.subject || "").toLowerCase();
      const qTopic = qRow?.topic || "";
      const matchKey = Object.keys(subjects).find(
        (k) => k.toLowerCase() === qSubject || subjects[k].name.toLowerCase() === qSubject,
      );
      mistakeSubjectKey = matchKey;
      const subjName = (matchKey && subjects[matchKey]?.name) || qRow?.subject || "Recent question";
      const topicName =
        (matchKey &&
          (subjects[matchKey]?.topics.find((t) => t.id === qTopic)?.name ||
            subjects[matchKey]?.topics.find((t) => t.name === qTopic)?.name)) ||
        qTopic ||
        "Last question";
      const fb = (h.feedback as string) || "";
      setRecentMistake({
        subject: subjName,
        topic: topicName,
        marks: Math.max(1, h.points_awarded || 1),
        keyword: fb.match(/keyword "([^"]+)"/)?.[1] || fb.match(/missed ['"]([^'"]+)['"]/)?.[1],
      });
    }

    if (items.length) {
      // Pick mission: prefer subject of recent mistake; else weakest by progress.
      let chosen = items[0];
      let reason = "Recommended to keep your momentum going.";
      if (mistakeSubjectKey) {
        const match = items.find((i) => i.key === mistakeSubjectKey);
        if (match) {
          chosen = match;
          reason = "Chosen because you lost marks here recently.";
        }
      } else {
        chosen = [...items].sort((a, b) => a.pct - b.pct)[0];
        reason = "Chosen because this is where you can gain marks fastest.";
      }
      setMission({
        subjectKey: chosen.key,
        subjectName: chosen.name,
        topic: chosen.topic,
        readiness: chosen.pct,
        reason,
      });
    }
  };

  const firstName = useMemo(
    () => profile?.full_name?.split(" ")[0] || "Student",
    [profile?.full_name],
  );
  const readiness = mission?.readiness ?? 0;
  const dash = 2 * Math.PI * 34;
  const dashOffset = dash * (1 - readiness / 100);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-blue-50 via-white to-white">
        <ZScribeLogo size={56} />
      </div>
    );
  }
  if (!user) return null;

  const quickActions = [
    { label: "Mission", icon: Crosshair, grad: "from-blue-500 to-cyan-400", onClick: () => mission && navigate(`/subjects`) },
    { label: "Practice", icon: Target, grad: "from-violet-500 to-fuchsia-400", onClick: () => navigate("/subjects") },
    { label: "Scanner", icon: Camera, grad: "from-cyan-500 to-emerald-400", onClick: () => navigate("/scanner") },
    { label: "Leaderboard", icon: Trophy, grad: "from-amber-500 to-orange-400", onClick: () => navigate("/leaderboards") },
  ];

  return (
    <div className="min-h-screen pb-28 text-slate-900 bg-gradient-to-b from-blue-50/70 via-white to-white">
      <Seo title="Your LGCSE Study Dashboard | Z-Scribe" description="See today's study mission, streaks and next steps across your LGCSE subjects on Z-Scribe." path="/dashboard" />
      {/* Decorative ambient orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-24 -left-16 h-72 w-72 rounded-full bg-blue-300/20 blur-3xl" />
        <div className="absolute top-40 -right-20 h-80 w-80 rounded-full bg-purple-300/20 blur-3xl" />
        <div className="absolute top-[55%] left-1/3 h-60 w-60 rounded-full bg-cyan-200/30 blur-3xl" />
      </div>

      <div className="w-full max-w-xl md:max-w-3xl lg:max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 md:pt-8 space-y-5 md:space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZScribeLogo size={40} />
            <div className="leading-tight">
              <p className="text-[15px] font-heading font-bold text-slate-900">Z-Scribe Study Hub</p>
              <p className="text-[11px] text-emerald-600 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Studying online
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="relative h-10 w-10 rounded-2xl bg-white border border-slate-200/70 shadow-sm flex items-center justify-center hover:shadow-md transition-shadow"
              aria-label="Notifications"
            >
              <Bell className="h-[18px] w-[18px] text-slate-700" strokeWidth={1.75} />
            </button>
            <button
              onClick={() => navigate("/settings")}
              className="h-10 w-10 rounded-2xl overflow-hidden border-2 border-white shadow-md ring-1 ring-blue-200/60 bg-gradient-to-br from-blue-500 via-cyan-400 to-purple-500 flex items-center justify-center"
              aria-label="Profile"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-sm font-bold text-white">{firstName[0]}</span>
              )}
            </button>
          </div>
        </header>

        {/* Greeting */}
        <section className="pt-1">
          <h1 className="text-[26px] sm:text-3xl md:text-4xl leading-tight font-heading font-bold text-slate-900">
            Hey, {firstName} <span className="inline-block animate-float">👋</span>
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">Your personal academic command center.</p>
        </section>

        {/* Quote */}
        {quote && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative rounded-3xl bg-white/80 backdrop-blur-xl border border-white shadow-[0_12px_30px_-14px_rgba(30,41,99,0.2)] p-4 overflow-hidden"
          >
            <div className="absolute -top-6 -right-6 h-24 w-24 rounded-full bg-gradient-to-br from-blue-200/50 to-purple-200/40 blur-2xl" />
            <div className="flex gap-3">
              <span className="h-9 w-9 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
                <QuoteIcon className="h-4 w-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] leading-snug text-slate-800 font-medium italic">
                  "{quote.quote}"
                </p>
                <p className="text-[11px] text-slate-500 mt-1.5 font-semibold tracking-wide">
                  — {quote.author}
                </p>
              </div>
            </div>
          </motion.section>
        )}

        {/* Quick actions */}
        <section className="grid grid-cols-4 gap-2.5 md:gap-4">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={a.onClick}
              className="group rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-all p-2.5 flex flex-col items-center gap-1.5"
            >
              <span
                className={`h-10 w-10 rounded-xl bg-gradient-to-br ${a.grad} text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform`}
              >
                <a.icon className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span className="text-[10.5px] font-semibold text-slate-700">{a.label}</span>
            </button>
          ))}
        </section>

        {/* Today's Mission */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-3xl overflow-hidden text-white shadow-[0_24px_50px_-18px_rgba(59,130,246,0.45)]"
          style={{
            background:
              "linear-gradient(135deg, #1e3a8a 0%, #2563eb 35%, #06b6d4 75%, #a855f7 100%)",
          }}
        >
          <div className="absolute inset-0 opacity-30 pointer-events-none">
            <div className="absolute -top-10 -right-10 h-44 w-44 rounded-full bg-white/20 blur-3xl" />
            <div className="absolute bottom-0 left-0 h-32 w-32 rounded-full bg-cyan-300/30 blur-2xl" />
          </div>
          <div className="relative flex items-center justify-between px-5 pt-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" strokeWidth={2} />
              <span className="text-[12px] font-semibold tracking-wide uppercase">Today's Mission</span>
            </div>
            <span className="text-[10px] font-semibold bg-white/15 backdrop-blur px-2.5 py-1 rounded-full">
              Form 5 · LGCSE
            </span>
          </div>
          <div className="relative px-5 pt-4 pb-5 flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90">
                <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.18)" strokeWidth="7" fill="none" />
                <circle
                  cx="40"
                  cy="40"
                  r="34"
                  stroke="white"
                  strokeWidth="7"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={dash}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 0.8s ease" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[20px] font-heading font-bold leading-none">{readiness}%</span>
                <span className="text-[9px] opacity-90 mt-1">Exam ready</span>
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] uppercase tracking-wider opacity-80 font-semibold">
                {mission?.subjectName || "Pick a subject"}
              </p>
              <p className="font-heading font-bold text-[18px] leading-tight mt-0.5 truncate">
                {mission?.topic || "Get started"}
              </p>
              <p className="text-[11.5px] opacity-90 mt-1.5 leading-snug">
                {mission?.reason || "Set up your subjects to get a personalised mission."}
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate("/subjects")}
            className="relative w-[calc(100%-2.5rem)] mx-5 mb-5 py-3 rounded-2xl bg-white text-slate-900 font-bold text-[14px] flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-shadow"
          >
            <Play className="h-4 w-4 fill-current" strokeWidth={0} />
            Resume Mission
          </button>
        </motion.section>

        {/* Mistake + Streak */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
          <div className="rounded-3xl bg-white border border-slate-100 p-4 shadow-sm">
            <div className="flex items-center gap-1.5 mb-2">
              <span className="h-7 w-7 rounded-xl bg-red-50 flex items-center justify-center">
                <XCircle className="h-4 w-4 text-red-500" strokeWidth={2} />
              </span>
              <span className="text-[12px] font-bold text-slate-900">Recent mistake</span>
            </div>
            {recentMistake ? (
              <>
                <p className="text-[11px] font-semibold text-slate-700 leading-snug">
                  {recentMistake.subject} · {recentMistake.topic}
                </p>
                <p className="text-[11px] text-red-600 font-bold mt-1">
                  Lost {recentMistake.marks} mark{recentMistake.marks > 1 ? "s" : ""}
                </p>
                <p className="text-[10.5px] text-slate-500 leading-snug mt-1">
                  {recentMistake.keyword
                    ? `Missed keyword "${recentMistake.keyword}".`
                    : "Review the feedback to recover marks."}
                </p>
              </>
            ) : (
              <p className="text-[11px] text-slate-500 leading-snug">
                No mistakes yet — practise a question to get personalised feedback.
              </p>
            )}
            <button
              onClick={() => navigate("/subjects")}
              className="mt-2.5 text-[11px] font-bold text-red-600 inline-flex items-center gap-1"
            >
              Practice again <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <div className="rounded-3xl bg-white border border-slate-100 p-4 shadow-sm">
            <div className="flex items-center gap-1.5 mb-2">
              <span className="h-7 w-7 rounded-xl bg-emerald-50 flex items-center justify-center">
                <ShieldCheck className="h-4 w-4 text-emerald-600" strokeWidth={2} />
              </span>
              <span className="text-[12px] font-bold text-slate-900">Win streak</span>
            </div>
            <p className="text-[11px] text-slate-700 font-semibold leading-snug">
              {stats.streak > 0 ? `${stats.streak}-day streak — keep it alive!` : "Start your streak today"}
            </p>
            <p className="text-[10.5px] text-slate-500 leading-snug mt-1">
              <span className="text-slate-900 font-bold">{stats.correct}</span> correct answers so far.
            </p>
            <p className="mt-2.5 text-[11px] font-bold text-emerald-600">Keep it going 🎉</p>
          </div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 md:gap-4">
          {[
            { icon: Flame, value: stats.streak, label: "Day streak", tint: "text-orange-500", bg: "bg-orange-50" },
            { icon: CheckCircle2, value: stats.correct, label: "Corrected", tint: "text-blue-600", bg: "bg-blue-50" },
            { icon: Trophy, value: stats.topicsMastered, label: "Mastered", tint: "text-amber-600", bg: "bg-amber-50" },
            { icon: Star, value: stats.xp.toLocaleString(), label: "Total XP", tint: "text-violet-600", bg: "bg-violet-50" },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-2xl bg-white border border-slate-100 p-3 text-center shadow-sm"
            >
              <span className={`mx-auto mb-1.5 h-8 w-8 rounded-xl ${s.bg} flex items-center justify-center`}>
                <s.icon className={`h-[18px] w-[18px] ${s.tint}`} strokeWidth={2} />
              </span>
              <p className="text-[17px] font-heading font-bold text-slate-900 leading-none">{s.value}</p>
              <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">{s.label}</p>
            </div>
          ))}
        </section>

        {/* Continue learning */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-[15px] font-heading font-bold text-slate-900">Continue learning</h2>
            <button
              onClick={() => navigate("/subjects")}
              className="text-[11px] font-bold text-blue-600"
            >
              See all
            </button>
          </div>
          <div className="rounded-3xl bg-white border border-slate-100 divide-y divide-slate-100 overflow-hidden shadow-sm">
            {profile && profile.selected_subjects.length === 0 && progressBySubject.length === 0 && (
              <div className="p-4 text-center text-[12px] text-slate-500">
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
                  className="w-full flex items-center gap-3 p-3.5 hover:bg-slate-50 transition-colors text-left"
                >
                  <div
                    className={`h-11 w-11 rounded-2xl ${meta.bg} flex items-center justify-center shrink-0`}
                  >
                    <Icon className={`h-5 w-5 ${meta.tint}`} strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-bold text-slate-900 text-[13.5px] truncate">{s.name}</p>
                      <span className="text-[11px] font-bold text-slate-900 tabular-nums">{s.pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-purple-500 transition-all"
                        style={{ width: `${s.pct}%` }}
                      />
                    </div>
                    <p className="text-[10.5px] text-slate-500 mt-1.5 truncate">{s.topic}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
};

export default Index;
