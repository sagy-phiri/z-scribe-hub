import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { subjects } from "@/data/subjects";
import StatCard from "@/components/StatCard";
import SubjectCard from "@/components/SubjectCard";
import ProgressSection from "@/components/ProgressSection";
import FocusAreas from "@/components/FocusAreas";
import SummaryModal from "@/components/SummaryModal";
import { toast } from "sonner";

const quotes = [
  { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
  { text: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
];

const Index = () => {
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quote = quotes[Math.floor(Date.now() / 86400000) % quotes.length];

  const handleSubtopicClick = async (subjectName: string, topicName: string, subtopic: string) => {
    setLoading(true);
    setError(null);
    setSummary(null);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("generate-summary", {
        body: { subject: subjectName, topic: topicName, subtopic },
      });

      if (fnError) throw fnError;
      setSummary(data.summary);
    } catch (err) {
      console.error(err);
      setError("Could not load the summary. Please try again.");
      toast.error("Failed to generate summary");
    } finally {
      setLoading(false);
    }
  };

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
          <p className="text-sm text-muted-foreground">👋 Welcome back, Student!</p>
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
          <StatCard value="7" label="Day Streak" emoji="🔥" colorClass="text-stat-amber" />
          <StatCard value="12" label="Topics Mastered" emoji="🌟" colorClass="text-stat-purple" />
          <StatCard value="48" label="Total Topics" emoji="📚" colorClass="text-stat-blue" />
          <StatCard value="42" label="Days to Exam" emoji="⏰" colorClass="text-destructive" />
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

        {/* Progress & Focus */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ProgressSection />
          <FocusAreas />
        </div>
      </main>

      {/* Summary Modal */}
      <SummaryModal
        summary={summary || ""}
        loading={loading}
        error={error}
        onClose={() => {
          setSummary(null);
          setError(null);
        }}
      />
    </div>
  );
};

export default Index;
