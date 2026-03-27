import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import Layout from "@/components/Layout";
import SubjectCard from "@/components/SubjectCard";
import SummaryModal from "@/components/SummaryModal";
import PracticeModal from "@/components/PracticeModal";
import { toast } from "sonner";

const Subjects = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [practiceInfo, setPracticeInfo] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);
  const [currentSubtopic, setCurrentSubtopic] = useState<{ subjectKey: string; topicId: string; subtopic: string } | null>(null);

  // Filter subjects to only selected ones
  const selectedKeys = profile?.selected_subjects || [];
  const filteredSubjects = selectedKeys.length > 0
    ? Object.entries(subjects).filter(([key]) => selectedKeys.includes(key))
    : Object.entries(subjects);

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
      await supabase
        .from("time_tracking")
        .update({ duration_seconds: existing.duration_seconds + 30 })
        .eq("id", existing.id);
    } else {
      await supabase.from("time_tracking").insert({
        user_id: user.id,
        subject_key: subjectKey,
        duration_seconds: 30,
        tracked_date: today,
      });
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

      if (cached?.summary) {
        setSummary(cached.summary);
      } else {
        const { data, error: fnError } = await supabase.functions.invoke("generate-summary", {
          body: { subject: subjectName, topic: topicName, subtopic },
        });
        if (fnError) throw fnError;
        setSummary(data.summary);

        supabase.functions.invoke("cache-summary", {
          body: { subjectKey, topicId: topic.id, subtopic, summary: data.summary },
        }).catch(console.error);
      }

      if (user) {
        await Promise.all([
          supabase.rpc("mark_summary_read" as any, {
            p_user_id: user.id,
            p_subject_key: subjectKey,
            p_topic_id: topic.id,
            p_subtopic: subtopic,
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
    <Layout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-heading font-bold text-foreground">📚 Your Subjects</h2>
          <span className="text-sm text-muted-foreground">{filteredSubjects.length} subjects</span>
        </div>

        <div className="space-y-2">
          {filteredSubjects.map(([key, subject]) => (
            <SubjectCard
              key={key}
              subjectKey={key}
              subject={subject}
              onSubtopicClick={handleSubtopicClick}
            />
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
          if (currentSubtopic) {
            setPracticeInfo(currentSubtopic);
            setSummary(null);
          }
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
    </Layout>
  );
};

export default Subjects;
