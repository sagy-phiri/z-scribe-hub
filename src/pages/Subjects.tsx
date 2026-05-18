import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LivingLayout from "@/components/LivingLayout";
import SubjectCard from "@/components/SubjectCard";
import SummaryModal from "@/components/SummaryModal";
import PracticeModal from "@/components/PracticeModal";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";
import Seo from "@/components/Seo";

const Subjects = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [practiceInfo, setPracticeInfo] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);
  const [currentSubtopic, setCurrentSubtopic] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);

  const selectedKeys = profile?.selected_subjects || [];
  const allEntries = Object.entries(subjects);
  const filteredSubjects = selectedKeys.length > 0
    ? [
        ...allEntries.filter(([key]) => selectedKeys.includes(key)),
        ...allEntries.filter(([key]) => !selectedKeys.includes(key)),
      ]
    : allEntries;

  const startTimeTracking = async (subjectKey: string) => {
    if (!user) return;
    const today = new Date().toISOString().split("T")[0];
    const { data: existing } = await supabase
      .from("time_tracking")
      .select("id, duration_seconds")
      .eq("user_id", user.id)
      .eq("subject_key", subjectKey)
      .eq("tracked_date", today)
      .maybeSingle();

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

    setCurrentSubtopic({ subjectKey, topicId: topic.id, subtopic });
    setLoading(true);
    setError(null);
    setSummary(null);

    try {
      const { data: cached } = await supabase
        .from("study_summaries")
        .select("summary")
        .eq("subject_key", subjectKey)
        .eq("topic_id", topic.id)
        .eq("subtopic", subtopic)
        .maybeSingle();

      const hasImageDiagrams = cached?.summary?.includes('"type":"image"');
      if (cached?.summary && hasImageDiagrams) {
        setSummary(cached.summary);
      } else {
        const { data, error: fnError } = await supabase.functions.invoke("generate-summary", {
          body: { subject: subjectName, topic: topicName, subtopic, learningStyle: profile?.learning_style || "mixed" },
        });
        if (fnError) throw fnError;
        if (data?.fallback || !data?.summary) {
          setError(data?.message || "AI help is temporarily unavailable. Try again later.");
        } else {
          setSummary(data.summary);
          supabase.functions.invoke("cache-summary", {
            body: { subjectKey, topicId: topic.id, subtopic, summary: data.summary },
          }).catch(console.error);
        }
      }

      if (user) {
        await Promise.all([
          supabase.rpc("mark_summary_read" as any, {
            p_user_id: user.id, p_subject_key: subjectKey, p_topic_id: topic.id, p_subtopic: subtopic,
          }),
          startTimeTracking(subjectKey),
        ]);
      }
    } catch (err) {
      console.error(err);
      setError("Could not load the summary. Please try again.");
      toast.error("Failed to generate summary");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LivingLayout>
      <Seo
        title="LGCSE Subjects — Z-Scribe Study Hub"
        description="Browse LGCSE subjects, open topic-by-topic summaries, and practise original exam-style questions."
        path="/subjects"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "LGCSE Subjects on Z-Scribe",
          itemListElement: Object.entries(subjects).map(([key, s]: [string, any], i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: {
              "@type": "Course",
              name: s?.name || key,
              description: `LGCSE ${s?.name || key} — syllabus-aligned topics and exam-style practice.`,
              provider: { "@type": "Organization", name: "Z-Scribe Study Hub" },
            },
          })),
        }}
      />
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
        <motion.div
          className="flex items-center gap-3 mb-2"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <div className="bg-primary/10 rounded-xl p-2.5">
            <BookOpen className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-2xl font-heading font-bold text-foreground">Your Subjects</h2>
            <p className="text-xs text-muted-foreground">{filteredSubjects.length} subjects</p>
          </div>
        </motion.div>

        <div className="space-y-2">
          {filteredSubjects.map(([key, subject], i) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <SubjectCard subjectKey={key} subject={subject} onSubtopicClick={handleSubtopicClick} />
            </motion.div>
          ))}
        </div>
      </div>

      <SummaryModal
        summary={summary || ""}
        loading={loading}
        error={error}
        subtopicName={currentSubtopic?.subtopic}
        subjectKey={currentSubtopic?.subjectKey}
        topicId={currentSubtopic?.topicId}
        learningStyle={profile?.learning_style}
        onClose={() => { setSummary(null); setError(null); setCurrentSubtopic(null); }}
        onPractice={() => {
          if (currentSubtopic) { setPracticeInfo(currentSubtopic); setSummary(null); }
        }}
      />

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
