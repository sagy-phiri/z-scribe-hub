import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LivingLayout from "@/components/LivingLayout";
import {
  BookOpen,
  Brain,
  PenLine,
  BarChart3,
  Sparkles,
  Zap,
  Flame,
  MessageSquare,
  Camera,
  Play,
  Calendar,
  Trophy,
  Users,
} from "lucide-react";
import PassProbabilityMeter from "@/components/PassProbabilityMeter";

const quotes = [
  {
    text: "Success is not final, failure is not fatal: it is the courage to continue that counts.",
    author: "Winston Churchill",
  },
  { text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },

  { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" },
  { text: "Dream big. Start small. Act now.", author: "Robin Sharma" },
  { text: "Believe you can and you're halfway there.", author: "Theodore Roosevelt" },
  { text: "The future belongs to those who prepare for it today.", author: "Malcolm X" },
  { text: "An investment in knowledge pays the best interest.", author: "Benjamin Franklin" },

  { text: "One topic mastered today is one step closer to the result you want.", author: "Z-Scribe" },
  {
    text: "Do not just read to finish. Read to understand, practise to remember, and review to improve.",
    author: "Z-Scribe",
  },
  {
    text: "Top achievers are not born in the exam room. They are built in the quiet hours of practice.",
    author: "Z-Scribe",
  },
  { text: "Every mistake is a message. Listen to it, fix it, and try again.", author: "Z-Scribe" },
  { text: "If the topic feels hard, that is exactly where growth begins.", author: "Z-Scribe" },
  { text: "You do not need to master the whole syllabus today. Master the next subtopic.", author: "Z-Scribe" },
  { text: "Practice until the question pattern stops surprising you.", author: "Z-Scribe" },
  { text: "Your marks improve when your mistakes stop repeating.", author: "Z-Scribe" },
  { text: "Small revision done daily beats panic done late.", author: "Z-Scribe" },
  { text: "Read the summary. Try the question. Check the mistake. Repeat the win.", author: "Z-Scribe" },

  { text: "Discipline is choosing your future over your excuses.", author: "Z-Scribe" },
  { text: "The student who reviews mistakes becomes dangerous in the exam room.", author: "Z-Scribe" },
  { text: "Do not study everything randomly. Attack one weakness at a time.", author: "Z-Scribe" },
  { text: "A weak topic is not your enemy. It is your next upgrade.", author: "Z-Scribe" },
  { text: "You are not behind. You are one focused session away from progress.", author: "Z-Scribe" },
  { text: "Confidence comes from proof. Practice gives you proof.", author: "Z-Scribe" },
  { text: "The syllabus looks big until you break it into topics.", author: "Z-Scribe" },
  { text: "Your future self is watching what you choose to do today.", author: "Z-Scribe" },
  {
    text: "Marks are not magic. They come from correct words, clear steps, and repeated practice.",
    author: "Z-Scribe",
  },
  { text: "The exam rewards understanding, not panic.", author: "Z-Scribe" },

  { text: "One question answered properly is better than ten pages read without focus.", author: "Z-Scribe" },
  { text: "Do not chase motivation only. Build a routine that works even when motivation is low.", author: "Z-Scribe" },
  { text: "If you can explain it simply, you are starting to own it.", author: "Z-Scribe" },
  { text: "The goal is not to look busy. The goal is to improve.", author: "Z-Scribe" },
  { text: "A top achiever is just a student who refused to practise blindly.", author: "Z-Scribe" },
  { text: "Learn the idea. Use the right words. Show the examiner the mark.", author: "Z-Scribe" },
  { text: "Every subtopic you master removes fear from the exam.", author: "Z-Scribe" },
  { text: "Your notes help you understand. Your practice proves you understand.", author: "Z-Scribe" },
  { text: "Do not fear difficult questions. Train for them.", author: "Z-Scribe" },
  { text: "Today’s focus becomes tomorrow’s confidence.", author: "Z-Scribe" },
];

// Hub node config
const hubNodes = [
  {
    id: "learn",
    label: "Learn",
    icon: BookOpen,
    path: "/subjects",
    color: "from-primary to-glow-purple",
    desc: "Study subjects & topics",
  },
  {
    id: "practice",
    label: "Practice",
    icon: Brain,
    path: "/subjects",
    color: "from-accent to-stat-blue",
    desc: "Test your knowledge",
  },
  {
    id: "notes",
    label: "Notes",
    icon: PenLine,
    path: "/subjects",
    color: "from-stat-purple to-primary",
    desc: "Write & refine notes",
  },
  {
    id: "progress",
    label: "Progress",
    icon: BarChart3,
    path: "/progress",
    color: "from-stat-green to-accent",
    desc: "Track your growth",
  },
];

const quickActions = [
  { label: "AI Chat", icon: MessageSquare, path: "/chat", color: "bg-primary/10 text-primary" },
  { label: "Scanner", icon: Camera, path: "/scanner", color: "bg-accent/10 text-accent" },
  { label: "Leaderboards", icon: Trophy, path: "/leaderboards", color: "bg-stat-amber/10 text-stat-amber" },
  { label: "Buddies", icon: Users, path: "/buddies", color: "bg-stat-green/10 text-stat-green" },
  { label: "Videos", icon: Play, path: "/videos", color: "bg-stat-purple/10 text-stat-purple" },
  { label: "Timetable", icon: Calendar, path: "/timetable", color: "bg-stat-blue/10 text-stat-blue" },
];

const Index = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, needsOnboarding } = useProfile();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ streak: 0, topicsStudied: 0, totalTopics: 0, xp: 0 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  // XP-based vibrancy level (0-1)
  const vibrancy = Math.min(stats.xp / 500, 1);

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
    const subjectEntries =
      selectedKeys.length > 0
        ? Object.entries(subjects).filter(([k]) => selectedKeys.includes(k))
        : Object.entries(subjects);
    subjectEntries.forEach(([_, s]) => s.topics.forEach((t) => (total += t.subtopics.length)));

    const { data: progress } = await supabase
      .from("student_progress")
      .select("subtopic, questions_correct")
      .eq("user_id", user.id);

    const topicsStudied = new Set((progress || []).map((p) => p.subtopic)).size;
    const xp = (progress || []).reduce((sum, p) => sum + p.questions_correct * 10, 0);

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
        <motion.div
          className="h-16 w-16 rounded-full border-4 border-primary/20 border-t-primary"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        />
      </div>
    );
  }

  if (!user) return null;

  return (
    <LivingLayout>
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-8" ref={containerRef}>
        {/* Greeting — compact, alive */}
        <motion.div
          className="text-center pt-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.6 }}
        >
          <motion.div
            className="inline-flex items-center gap-2 bg-card/60 backdrop-blur-xl border border-border/30 rounded-full px-5 py-2 mb-4"
            whileHover={{ scale: 1.05 }}
          >
            <div className="h-2 w-2 rounded-full bg-stat-green animate-pulse" />
            <span className="text-xs text-muted-foreground font-medium">
              {profile?.school_name || "Z-scribe"} • Online
            </span>
          </motion.div>
          <h1 className="text-3xl sm:text-4xl font-heading font-bold text-foreground">
            Hey, {profile?.full_name?.split(" ")[0] || "Student"} <span className="inline-block animate-float">👋</span>
          </h1>
          <p className="text-muted-foreground text-sm mt-2 max-w-md mx-auto italic">
            "{quote.text}" — <span className="text-foreground/70">{quote.author}</span>
          </p>
        </motion.div>

        {/* Stats — energy bar style */}
        <motion.div
          className="grid grid-cols-4 gap-2 sm:gap-3"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
        >
          {[
            {
              value: stats.streak,
              label: "Streak",
              icon: Flame,
              color: "text-stat-amber",
              glow: "shadow-stat-amber/20",
            },
            { value: stats.xp, label: "XP", icon: Zap, color: "text-primary", glow: "shadow-primary/20" },
            {
              value: stats.topicsStudied,
              label: "Studied",
              icon: BookOpen,
              color: "text-stat-purple",
              glow: "shadow-stat-purple/20",
            },
            {
              value: stats.totalTopics,
              label: "Total",
              icon: Sparkles,
              color: "text-stat-blue",
              glow: "shadow-stat-blue/20",
            },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              className={`bg-card/60 backdrop-blur-xl border border-border/30 rounded-2xl p-3 text-center shadow-lg ${stat.glow} hover:shadow-xl transition-shadow`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 + i * 0.08 }}
              whileHover={{ scale: 1.05, y: -2 }}
            >
              <stat.icon className={`h-4 w-4 ${stat.color} mx-auto mb-1`} />
              <p className={`text-xl sm:text-2xl font-heading font-bold ${stat.color}`}>{stat.value}</p>
              <p className="text-[10px] text-muted-foreground">{stat.label}</p>
            </motion.div>
          ))}
        </motion.div>

        {/* AI Core Hub — orbiting nodes */}
        <motion.div className="relative" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
          {/* Central core */}
          <div className="flex justify-center mb-6">
            <motion.div
              className="relative"
              animate={{
                boxShadow: [
                  `0 0 20px hsl(var(--daily-primary) / 0.2)`,
                  `0 0 40px hsl(var(--daily-primary) / 0.4)`,
                  `0 0 20px hsl(var(--daily-primary) / 0.2)`,
                ],
              }}
              transition={{ duration: 3, repeat: Infinity }}
              style={{ borderRadius: "50%" }}
            >
              <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 border border-primary/30 backdrop-blur-xl flex items-center justify-center">
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
                  <Sparkles className="h-8 w-8 sm:h-10 sm:w-10 text-primary" />
                </motion.div>
              </div>
              {/* Orbiting ring */}
              <motion.div
                className="absolute inset-[-8px] border border-primary/20 rounded-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
              />
              <motion.div
                className="absolute inset-[-18px] border border-accent/10 rounded-full"
                animate={{ rotate: -360 }}
                transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
              />
            </motion.div>
          </div>

          {/* Hub nodes — grid on mobile, orbiting feel */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-md mx-auto">
            {hubNodes.map((node, i) => (
              <motion.button
                key={node.id}
                onClick={() => navigate(node.path)}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
                className="relative group"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + i * 0.1, type: "spring", stiffness: 200 }}
                whileHover={{ scale: 1.04, y: -4 }}
                whileTap={{ scale: 0.96 }}
              >
                <div className="bg-card/70 backdrop-blur-xl border border-border/40 rounded-2xl p-5 sm:p-6 text-center relative overflow-hidden transition-all group-hover:border-primary/40 group-hover:shadow-lg group-hover:shadow-primary/10">
                  {/* Background gradient */}
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${node.color} opacity-0 group-hover:opacity-10 transition-opacity duration-500`}
                  />

                  <motion.div
                    className={`inline-flex p-3 rounded-2xl bg-gradient-to-br ${node.color} mb-3`}
                    animate={hoveredNode === node.id ? { rotate: [0, -5, 5, 0] } : {}}
                    transition={{ duration: 0.5 }}
                  >
                    <node.icon className="h-6 w-6 text-primary-foreground" />
                  </motion.div>
                  <h3 className="font-heading font-bold text-foreground text-base">{node.label}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{node.desc}</p>

                  {/* Pulse dot */}
                  <motion.div
                    className="absolute top-3 right-3 h-2 w-2 rounded-full bg-primary"
                    animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity, delay: i * 0.5 }}
                  />
                </div>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Quick actions — floating chips */}
        <motion.div
          className="flex flex-wrap justify-center gap-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          {quickActions.map((action, i) => (
            <motion.button
              key={action.label}
              onClick={() => navigate(action.path)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full ${action.color} border border-border/30 backdrop-blur-xl text-sm font-medium transition-all hover:shadow-md`}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.9 + i * 0.05 }}
            >
              <action.icon className="h-4 w-4" />
              {action.label}
            </motion.button>
          ))}
        </motion.div>

        {/* Pass Probability Meter */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95 }}>
          <PassProbabilityMeter />
        </motion.div>

        {/* Magnetic flow suggestion */}
        <motion.div
          className="bg-card/50 backdrop-blur-xl border border-border/30 rounded-2xl p-5 text-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1 }}
          whileHover={{ borderColor: "hsl(var(--primary) / 0.3)" }}
        >
          <div className="flex items-center justify-center gap-2 mb-2">
            <motion.div animate={{ rotate: [0, 10, -10, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <Zap className="h-5 w-5 text-primary" />
            </motion.div>
            <span className="text-xs font-bold text-primary uppercase tracking-wider">Suggested Flow</span>
          </div>
          <div className="flex items-center justify-center gap-1 text-sm text-muted-foreground flex-wrap">
            {["Learn", "→", "Practice", "→", "Review", "→", "Notes"].map((step, i) => (
              <motion.span
                key={i}
                className={
                  step === "→"
                    ? "text-primary/50"
                    : "bg-secondary/50 px-2.5 py-1 rounded-lg font-medium text-foreground"
                }
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.1 + i * 0.1 }}
              >
                {step}
              </motion.span>
            ))}
          </div>
          <motion.button
            onClick={() => navigate("/subjects")}
            className="mt-3 text-xs text-primary font-semibold hover:underline"
            whileHover={{ scale: 1.05 }}
          >
            Start your flow →
          </motion.button>
        </motion.div>

        {/* XP vibrancy indicator */}
        {vibrancy > 0 && (
          <motion.div
            className="text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2 }}
          >
            <div className="inline-flex items-center gap-2 bg-primary/5 border border-primary/20 rounded-full px-4 py-2">
              <div className="flex gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <motion.div
                    key={i}
                    className={`h-3 w-1 rounded-full ${i / 5 < vibrancy ? "bg-primary" : "bg-primary/20"}`}
                    animate={i / 5 < vibrancy ? { scaleY: [1, 1.5, 1] } : {}}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.1 }}
                  />
                ))}
              </div>
              <span className="text-[10px] text-primary font-medium">
                Environment energy: {Math.round(vibrancy * 100)}%
              </span>
            </div>
          </motion.div>
        )}
      </div>
    </LivingLayout>
  );
};

export default Index;
