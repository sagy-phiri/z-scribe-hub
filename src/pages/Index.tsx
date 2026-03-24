import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import StatCard from "@/components/StatCard";
import { BookOpen, BarChart3, Calendar } from "lucide-react";

const quotes = [
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
  { text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
];

const Index = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ streak: 0, mastered: 0, totalTopics: 0, daysToExam: 42 });

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user) loadStats();
  }, [user]);

  const loadStats = async () => {
    if (!user) return;
    let total = 0;
    Object.values(subjects).forEach((s) => s.topics.forEach((t) => (total += t.subtopics.length)));

    const { data: progress } = await supabase
      .from("student_progress")
      .select("questions_attempted, questions_correct")
      .eq("user_id", user.id);

    const mastered = (progress || []).filter(
      (p) => p.questions_attempted >= 3 && p.questions_correct / p.questions_attempted >= 0.8
    ).length;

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

    setStats({ streak, mastered, totalTopics: total, daysToExam: 42 });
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
    { label: "Study Subjects", desc: "Browse all 20 LGCSE subjects", icon: BookOpen, path: "/subjects", color: "bg-primary/10 text-primary" },
    { label: "My Progress", desc: "Track your performance", icon: BarChart3, path: "/progress", color: "bg-accent/10 text-accent" },
    { label: "Timetable", desc: "Plan your study schedule", icon: Calendar, path: "/timetable", color: "bg-stat-purple/10 text-stat-purple" },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Quote */}
        <div className="bg-card rounded-xl p-5 border border-border shadow-sm text-center">
          <p className="text-card-foreground italic leading-relaxed">"{quote.text}"</p>
          <p className="text-muted-foreground text-sm mt-2">— {quote.author}</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard value={stats.streak} label="Day Streak" emoji="🔥" colorClass="text-stat-amber" />
          <StatCard value={stats.mastered} label="Topics Mastered" emoji="🌟" colorClass="text-stat-purple" />
          <StatCard value={stats.totalTopics} label="Total Topics" emoji="📚" colorClass="text-stat-blue" />
          <StatCard value={stats.daysToExam} label="Days to Exam" emoji="⏰" colorClass="text-destructive" />
        </div>

        {/* Quick Navigation Cards */}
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
