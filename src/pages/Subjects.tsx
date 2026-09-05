import { useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LivingLayout from "@/components/LivingLayout";
import SubjectCard from "@/components/SubjectCard";
import InteractiveSummary from "@/components/InteractiveSummary";
import PracticeModal from "@/components/PracticeModal";
import { BookOpen } from "lucide-react";
import Seo from "@/components/Seo";

const Subjects = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [active, setActive] = useState<{ subjectKey: string; subjectName: string; topicId: string; topicName: string; subtopic: string } | null>(null);
  const [practiceInfo, setPracticeInfo] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);

  const selectedKeys = profile?.selected_subjects || [];
  const allEntries = Object.entries(subjects);
  // Show ONLY the subjects this user picked. Never leak other users' or default subjects.
  const filteredSubjects = allEntries.filter(([key]) => selectedKeys.includes(key));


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

  const handleSubtopicClick = async (subjectName: string, topicName: string, subtopic: string) => {
    const entry = Object.entries(subjects).find(([_, s]) => s.name === subjectName);
    if (!entry) return;
    const [subjectKey, subject] = entry;
    const topic = subject.topics.find((t) => t.name === topicName);
    if (!topic) return;
    setActive({ subjectKey, subjectName, topicId: topic.id, topicName, subtopic });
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
            <h2 className="text-2xl font-heading font-bold text-foreground">Your Subjects</h2>
            <p className="text-xs text-muted-foreground">{filteredSubjects.length} subjects</p>
          </div>
        </motion.div>

        {filteredSubjects.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-6 text-center space-y-3">
            <p className="text-base font-heading font-bold text-foreground">Choose your subjects</p>
            <p className="text-sm text-muted-foreground">
              You haven't picked any LGCSE subjects yet. Pick the ones you're studying so we can personalise practice and summaries.
            </p>
            <a
              href="/settings"
              className="inline-block bg-primary text-primary-foreground rounded-xl px-4 py-2 text-sm font-semibold"
            >
              Pick subjects in Settings
            </a>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredSubjects.map(([key, subject], i) => (
              <motion.div key={key} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <SubjectCard subjectKey={key} subject={subject} onSubtopicClick={handleSubtopicClick} />
              </motion.div>
            ))}
          </div>
        )}

      </div>

      {active && (
        <InteractiveSummary
          subject={active.subjectName}
          topic={active.topicName}
          subtopic={active.subtopic}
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
