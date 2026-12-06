import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LivingLayout from "@/components/LivingLayout";
import SubjectCard from "@/components/SubjectCard";
import InteractiveSummary from "@/components/InteractiveSummary";
import PracticeModal from "@/components/PracticeModal";
import { BookOpen, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import Seo from "@/components/Seo";

const Subjects = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, error, refetch } = useProfile();
  const [active, setActive] = useState<{ subjectKey: string; subjectName: string; topicId: string; topicName: string; subtopic: string } | null>(null);
  const [practiceInfo, setPracticeInfo] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);

  const selectedKeys = profile?.selected_subjects || [];
  const allEntries = Object.entries(subjects);
  // Show ONLY the subjects this user picked. Never leak other users' or default subjects.
  const filteredSubjects = allEntries.filter(([key]) => selectedKeys.includes(key));
  const subjectsLoading = authLoading || profileLoading;


  const startTimeTracking = async (subjectKey: string) => {
    if (!user) return;
    const today = new Date().toISOString().split("T")[0];
    const { data: existing } = await supabase
      .from("time_tracking").select("id, duration_seconds")
      .eq("user_id", user.id).eq("subject_key", subjectKey).eq("tracked_date", today).maybeSingle();
    if (existing) {
      await supabase.from("time_tracking").update({ duration_seconds: existing.duration_seconds + 30 }).eq("id", existing.id);
    } else {
      await supabase.from("time_tracking").insert({ user_id: user.id, subject_key: subjectKey, duration_seconds: 30, tracked_date: today });
    }
  };

  const handleTopicClick = async (subjectName: string, topicName: string, topicId: string, subtopic: string) => {
    const entry = Object.entries(subjects).find(([_, s]) => s.name === subjectName);
    if (!entry) return;
    const [subjectKey] = entry;
    setActive({ subjectKey, subjectName, topicId, topicName, subtopic });
    startTimeTracking(subjectKey);
  };

  return (
    <LivingLayout>
      <Seo
        title="LGCSE Subjects — Z-Scribe Study Hub"
        description="Browse LGCSE subjects and open interactive Z-Scribe summaries with practice questions."
        path="/subjects"
      />
      <div className="w-full max-w-4xl xl:max-w-5xl mx-auto px-0 sm:px-2 py-6 space-y-4">
        <motion.div className="flex items-center gap-3 mb-2" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
          <div className="bg-primary/10 rounded-xl p-2.5">
            <BookOpen className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground">Your Subjects</h1>
            {!subjectsLoading && profile && <p className="text-xs text-muted-foreground">{filteredSubjects.length} subjects</p>}
          </div>
        </motion.div>

        {subjectsLoading ? (
          <div role="status" aria-label="Loading your subjects" className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          </div>
        ) : error ? (
          <div role="alert" className="py-8 text-center space-y-3">
            <p className="text-sm text-muted-foreground">Your subjects couldn't load. Please try again.</p>
            <Button variant="outline" onClick={() => void refetch()}><RefreshCw className="h-4 w-4 mr-2" />Try again</Button>
          </div>
        ) : !profile ? null : filteredSubjects.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-6 text-center space-y-3">
            <p className="text-base font-heading font-bold text-foreground">Choose your subjects</p>
            <p className="text-sm text-muted-foreground">
              You haven't picked any LGCSE subjects yet. Pick the ones you're studying so we can personalise practice and summaries.
            </p>
            <Button asChild><Link to="/settings">Pick subjects in Settings</Link></Button>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredSubjects.map(([key, subject], i) => (
              <motion.div key={key} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <SubjectCard subjectKey={key} subject={subject} onTopicClick={handleTopicClick} />
              </motion.div>
            ))}
          </div>
        )}

      </div>

      {active && (
        <InteractiveSummary
          subject={active.subjectName}
          topic={active.topicName}
          chapterName={active.subtopic}
          subjectKey={active.subjectKey}
          topicId={active.topicId}
          onClose={() => setActive(null)}
          onPractice={() => {
            setPracticeInfo({ subjectKey: active.subjectKey, topicId: active.topicId, subtopic: active.subtopic });
            setActive(null);
          }}
        />
      )}

      {practiceInfo && (
        <PracticeModal
          subjectKey={practiceInfo.subjectKey}
          topicId={practiceInfo.topicId}
          subtopic={practiceInfo.subtopic}
          onClose={() => setPracticeInfo(null)}
        />
      )}
    </LivingLayout>
  );
};

export default Subjects;
