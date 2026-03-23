import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import StatCard from "@/components/StatCard";
import SubjectCard from "@/components/SubjectCard";
import DynamicProgress from "@/components/DynamicProgress";
import FocusAreas from "@/components/FocusAreas";
import SummaryModal from "@/components/SummaryModal";
import PracticeModal from "@/components/PracticeModal";
import StudyTimetable from "@/components/StudyTimetable";
import TimeTracker from "@/components/TimeTracker";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const quotes = [
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
  { text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
];

const Index = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [practiceInfo, setPracticeInfo] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);
  const [currentSubtopic, setCurrentSubtopic] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);
  const [stats, setStats] = useState({ streak: 0, mastered: 0, totalTopics: 0, daysToExam: 42 });
  const [profileName, setProfileName] = useState("");

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth");
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (user) {
      loadStats();
      loadProfile();
    }
  }, [user]);

  const loadProfile = async () => {
    if (!user) return;
    const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    if (data?.full_name) setProfileName(data.full_name);
  };

  const loadStats = async () => {
    if (!user) return;
    // Count total topics
    let total = 0;
    Object.values(subjects).forEach((s) => s.topics.forEach((t) => (total += t.subtopics.length)));

    // Count mastered (>80% correct with 3+ attempts)
    const { data: progress } = await supabase
      .from("student_progress")
      .select("questions_attempted, questions_correct")
      .eq("user_id", user.id);

    const mastered = (progress || []).filter(
      (p) => p.questions_attempted >= 3 && p.questions_correct / p.questions_attempted >= 0.8
    ).length;

    // Calculate streak (days with activity)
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

  const handleSubtopicClick = async (subjectName: string, topicName: string, subtopic: string) => {
    // Find subject key and topic id
    const entry = Object.entries(subjects).find(([_, s]) => s.name === subjectName);
    if (!entry) return;
    const [subjectKey, subject] = entry;
    const topic = subject.topics.find((t) => t.name === topicName);
    if (!topic) return;

    setCurrentSubtopic({ subjectKey, topicId: topic.id, subtopic });
    setLoading(true);
    setError(null);
    setSummary(null);

    try {
      // Check DB cache first
      const { data: cached } = await supabase
        .from("study_summaries")
        .select("summary")
        .eq("subject_key", subjectKey)
        .eq("topic_id", topic.id)
        .eq("subtopic", subtopic)
        .maybeSingle();

      if (cached?.summary) {
        setSummary(cached.summary);
        // Mark as read
        if (user) {
          await supabase.rpc("mark_summary_read" as any, {
            p_user_id: user.id,
            p_subject_key: subjectKey,
            p_topic_id: topic.id,
            p_subtopic: subtopic,
          });
        }
        return;
      }

      // Generate via edge function
      const { data, error: fnError } = await supabase.functions.invoke("generate-summary", {
        body: { subject: subjectName, topic: topicName, subtopic },
      });

      if (fnError) throw fnError;
      setSummary(data.summary);

      // Cache the summary (fire and forget)
      supabase.functions.invoke("cache-summary", {
        body: { subjectKey, topicId: topic.id, subtopic, summary: data.summary },
      }).catch(console.error);

      // Mark as read
      if (user) {
        await supabase.rpc("mark_summary_read" as any, {
          p_user_id: user.id,
          p_subject_key: subjectKey,
          p_topic_id: topic.id,
          p_subtopic: subtopic,
        });
      }
    } catch (err) {
      console.error(err);
      setError("Could not load the summary. Please try again.");
      toast.error("Failed to generate summary");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground">
              Z-scribe <span className="text-primary">LGCSE Study Hub</span>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground">👋 {profileName || user.email}</p>
            <Button variant="outline" size="sm" onClick={() => { signOut(); navigate("/auth"); }}>
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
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

        {/* Subjects */}
        <div>
          <h2 className="text-lg font-heading font-semibold text-foreground mb-3">Your Subjects</h2>
          <div className="space-y-2">
            {Object.entries(subjects).map(([key, subject]) => (
              <SubjectCard
                key={key}
                subjectKey={key}
                subject={subject}
                onSubtopicClick={handleSubtopicClick}
              />
            ))}
          </div>
        </div>

        {/* Progress, Focus, Time Tracker */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DynamicProgress />
          <FocusAreas />
        </div>

        {/* Time Tracker & Timetable */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TimeTracker />
          <StudyTimetable />
        </div>
      </main>

      {/* Summary Modal */}
      <SummaryModal
        summary={summary || ""}
        loading={loading}
        error={error}
        subtopicName={currentSubtopic?.subtopic}
        onClose={() => {
          setSummary(null);
          setError(null);
          setCurrentSubtopic(null);
        }}
        onPractice={() => {
          if (currentSubtopic) {
            setPracticeInfo(currentSubtopic);
            setSummary(null);
          }
        }}
      />

      {/* Practice Modal */}
      {practiceInfo && (
        <PracticeModal
          subjectKey={practiceInfo.subjectKey}
          topicId={practiceInfo.topicId}
          subtopic={practiceInfo.subtopic}
          onClose={() => {
            setPracticeInfo(null);
            loadStats();
          }}
        />
      )}
    </div>
  );
};

export default Index;
