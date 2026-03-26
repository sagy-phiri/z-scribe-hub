import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import Layout from "@/components/Layout";
import StatCard from "@/components/StatCard";
import { BookOpen, BarChart3, Calendar, Sparkles, MessageSquare, Camera, Zap } from "lucide-react";

const quotes = [
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
  { text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
];

const Index = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, needsOnboarding } = useProfile();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ streak: 0, topicsStudied: 0, totalTopics: 0, xp: 0 });

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user && profile && !needsOnboarding) loadStats();
    if (user && needsOnboarding) navigate("/onboarding");
  }, [user, profile, needsOnboarding]);

  const loadStats = async () => {
    if (!user) return;
    const selectedKeys = profile?.selected_subjects || [];
    let total = 0;
    const subjectEntries = selectedKeys.length > 0
      ? Object.entries(subjects).filter(([k]) => selectedKeys.includes(k))
      : Object.entries(subjects);
    subjectEntries.forEach(([_, s]) => s.topics.forEach((t) => (total += t.subtopics.length)));

    const { data: progress } = await supabase
      .from("student_progress")
      .select("subtopic, questions_correct")
      .eq("user_id", user.id);

    const topicsStudied = new Set((progress || []).map((p) => p.subtopic)).size;
    const xp = (progress || []).reduce((sum, p) => sum + (p.questions_correct * 10), 0);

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

    setStats({ streak, topicsStudied, totalTopics: total, xp });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-12 w-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return null;

  const quickLinks = [
    { label: "Study", desc: "Browse subjects", icon: BookOpen, path: "/subjects", gradient: "from-primary/20 to-glow-purple/10" },
    { label: "Progress", desc: "Track performance", icon: BarChart3, path: "/progress", gradient: "from-accent/20 to-stat-green/10" },
    { label: "Timetable", desc: "Study schedule", icon: Calendar, path: "/timetable", gradient: "from-stat-purple/20 to-primary/10" },
    { label: "AI Chat", desc: "Ask anything", icon: MessageSquare, path: "/chat", gradient: "from-glow-accent/20 to-primary/10" },
    { label: "Scanner", desc: "Scan questions", icon: Camera, path: "/scanner", gradient: "from-stat-amber/20 to-primary/10" },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Hero */}
        <div className="relative glass rounded-2xl p-6 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-glow-accent/10 pointer-events-none" />
          <div className="relative">
            <div className="flex items-start gap-3 mb-3">
              <div className="bg-primary/15 rounded-xl p-2 animate-float">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="font-heading font-bold text-foreground text-lg">
                  Welcome back, {profile?.full_name?.split(" ")[0] || user.email?.split("@")[0]}! 👋
                </h2>
                {profile?.school_name && (
                  <p className="text-xs text-muted-foreground mt-0.5">🏫 {profile.school_name}</p>
                )}
              </div>
            </div>
            <blockquote className="border-l-2 border-primary/40 pl-4 mt-3">
              <p className="text-foreground/80 italic text-sm leading-relaxed">"{quote.text}"</p>
              <p className="text-muted-foreground text-xs mt-1">— {quote.author}</p>
            </blockquote>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard value={stats.streak} label="Day Streak" emoji="🔥" colorClass="text-stat-amber" />
          <StatCard value={stats.xp} label="XP Earned" emoji="⚡" colorClass="text-primary" />
          <StatCard value={stats.topicsStudied} label="Studied" emoji="📖" colorClass="text-stat-purple" />
          <StatCard value={stats.totalTopics} label="Total" emoji="📚" colorClass="text-stat-blue" />
        </div>

        {/* Quick links */}
        <div>
          <h2 className="text-lg font-heading font-semibold text-foreground mb-3 flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" /> Quick Access
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {quickLinks.map((link) => (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                className="glass rounded-xl p-4 text-left glass-hover group"
              >
                <div className={`inline-flex p-2.5 rounded-lg bg-gradient-to-br ${link.gradient} mb-3 group-hover:scale-110 transition-transform`}>
                  <link.icon className="h-5 w-5 text-foreground" />
                </div>
                <h3 className="font-heading font-semibold text-card-foreground text-sm">{link.label}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{link.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Index;
