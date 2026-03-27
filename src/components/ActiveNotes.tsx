import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PenLine, Sparkles, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  subjectKey: string;
  topicId: string;
  subtopic: string;
  onClose: () => void;
}

interface AnalysisResult {
  missingConcepts: string[];
  misunderstandings: string[];
  suggestions: string[];
  improvedNotes: string;
}

const ActiveNotes = ({ subjectKey, topicId, subtopic, onClose }: Props) => {
  const { user } = useAuth();
  const [noteText, setNoteText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleAnalyze = async () => {
    if (!noteText.trim() || !user) return;
    setAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke("analyze-notes", {
        body: { notes: noteText, subject: subjectKey, topic: topicId, subtopic },
      });
      if (error) throw error;
      setResult(data);

      // Save to database
      await supabase.from("student_notes" as any).upsert({
        user_id: user.id,
        subject_key: subjectKey,
        topic_id: topicId,
        subtopic,
        note_text: noteText,
        ai_feedback: data,
        improved_notes: data.improvedNotes,
        missing_concepts: data.missingConcepts,
      } as any, { onConflict: "user_id,subject_key,topic_id,subtopic" } as any);
    } catch (err: any) {
      toast.error(err.message || "Failed to analyze notes");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-foreground/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-4xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-border">
        {/* Header */}
        <div className="bg-gradient-to-r from-accent/15 via-primary/5 to-accent/10 px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-accent rounded-xl p-2.5 shadow-sm">
              <PenLine className="h-5 w-5 text-accent-foreground" />
            </div>
            <div>
              <h3 className="text-lg font-heading font-bold text-card-foreground">Write in Your Own Words</h3>
              <p className="text-xs text-muted-foreground">{subtopic}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-6">
          {!result ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                ✍️ Write what you've learned about <strong className="text-foreground">{subtopic}</strong> in your own words. Our AI will analyze your understanding and suggest improvements.
              </p>
              <Textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Write your notes here... Explain the topic as if you're teaching it to a friend."
                className="min-h-[200px] text-sm"
              />
              <Button onClick={handleAnalyze} disabled={analyzing || noteText.trim().length < 20} className="gap-2 w-full">
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {analyzing ? "Analyzing..." : "Analyze My Notes"}
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Side by side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h4 className="text-sm font-heading font-bold text-muted-foreground flex items-center gap-2">
                    <PenLine className="h-4 w-4" /> Your Notes
                  </h4>
                  <div className="bg-secondary/30 rounded-xl p-4 text-sm text-card-foreground whitespace-pre-wrap border border-border">
                    {noteText}
                  </div>
                </div>
                <div className="space-y-2">
                  <h4 className="text-sm font-heading font-bold text-primary flex items-center gap-2">
                    <Sparkles className="h-4 w-4" /> Improved Version
                  </h4>
                  <div className="bg-primary/5 rounded-xl p-4 text-sm text-card-foreground whitespace-pre-wrap border border-primary/20">
                    {result.improvedNotes}
                  </div>
                </div>
              </div>

              {/* Missing concepts */}
              {result.missingConcepts.length > 0 && (
                <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-4">
                  <h4 className="text-sm font-heading font-bold text-destructive flex items-center gap-2 mb-2">
                    <AlertTriangle className="h-4 w-4" /> Missing Concepts
                  </h4>
                  <ul className="space-y-1">
                    {result.missingConcepts.map((c, i) => (
                      <li key={i} className="text-sm text-card-foreground flex items-start gap-2">
                        <span className="text-destructive mt-0.5">•</span> {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Suggestions */}
              {result.suggestions.length > 0 && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                  <h4 className="text-sm font-heading font-bold text-primary flex items-center gap-2 mb-2">
                    <CheckCircle2 className="h-4 w-4" /> Suggestions
                  </h4>
                  <ul className="space-y-1">
                    {result.suggestions.map((s, i) => (
                      <li key={i} className="text-sm text-card-foreground flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span> {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-3">
                <Button variant="outline" onClick={() => { setResult(null); }} className="flex-1">
                  Edit My Notes
                </Button>
                <Button onClick={onClose} className="flex-1">Done</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ActiveNotes;
