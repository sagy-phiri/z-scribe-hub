import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import Layout from "@/components/Layout";
import StatCard from "@/components/StatCard";
import { BookOpen, BarChart3, Calendar, Sparkles } from "lucide-react";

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
  const [stats, setStats] = useState({ streak: 0, topicsStudied: 0, totalTopics: 0 });

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user && profile && !needsOnboarding) {
      navigate("/", { replace: true });
      loadStats();
    }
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
      .select("subtopic")
      .eq("user_id", user.id)
      .gt("summaries_read", 0);

    const topicsStudied = new Set((progress || []).map((p) => p.subtopic)).size;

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
        if (timeData.some((t) => t.tracked_date === dateStr)) {
          streak++;
        } else if (i > 0) break;
      }
    }

    setStats({ streak, topicsStudied, totalTopics: total });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return null;

  const quickLinks = [
    { label: "Study Subjects", desc: "Browse your LGCSE subjects", icon: BookOpen, path: "/subjects", color: "bg-primary/10 text-primary" },
    { label: "My Progress", desc: "Track your performance", icon: BarChart3, path: "/progress", color: "bg-accent/10 text-accent" },
    { label: "Timetable", desc: "Plan your study schedule", icon: Calendar, path: "/timetable", color: "bg-stat-purple/10 text-stat-purple" },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Welcome + Quote */}
        <div className="bg-gradient-to-br from-primary/10 via-card to-accent/5 rounded-2xl p-6 border border-border shadow-sm">
          <div className="flex items-start gap-3 mb-3">
            <Sparkles className="h-5 w-5 text-primary mt-0.5 shrink-0" />
            <div>
              <h2 className="font-heading font-bold text-foreground text-lg">
                Welcome back, {profile?.full_name?.split(" ")[0] || user.email?.split("@")[0]}! 👋
              </h2>
              {profile?.school_name && (
                <p className="text-xs text-muted-foreground mt-0.5">🏫 {profile.school_name}</p>
              )}
            </div>
          </div>
          <blockquote className="border-l-2 border-primary/30 pl-4 mt-3">
            <p className="text-card-foreground italic text-sm leading-relaxed">"{quote.text}"</p>
            <p className="text-muted-foreground text-xs mt-1">— {quote.author}</p>
          </blockquote>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard value={stats.streak} label="Day Streak" emoji="🔥" colorClass="text-stat-amber" />
          <StatCard value={stats.topicsStudied} label="Topics Studied" emoji="📖" colorClass="text-stat-purple" />
          <StatCard value={stats.totalTopics} label="Total Topics" emoji="📚" colorClass="text-stat-blue" />
        </div>

        {/* Quick Navigation */}
        <div>
          <h2 className="text-lg font-heading font-semibold text-foreground mb-3">Quick Access</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {quickLinks.map((link) => (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                className="bg-card rounded-xl border border-border shadow-sm p-5 text-left hover:shadow-md hover:border-primary/30 transition-all group"
              >
                <div className={`inline-flex p-2.5 rounded-lg ${link.color} mb-3 group-hover:scale-110 transition-transform`}>
                  <link.icon className="h-5 w-5" />
                </div>
                <h3 className="font-heading font-semibold text-card-foreground">{link.label}</h3>
                <p className="text-sm text-muted-foreground mt-1">{link.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Index;
