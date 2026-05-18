import { Button } from "@/components/ui/button";
import { BookOpen, ListChecks, ArrowLeft } from "lucide-react";

interface Props {
  subtopic: string;
  onPractice?: () => void;
  onRelated?: () => void;
  onBack?: () => void;
}

/** Shown when a summary doesn't exist yet and AI can't generate one. */
const SummaryFallback = ({ subtopic, onPractice, onRelated, onBack }: Props) => (
  <div className="text-center py-10 px-6 space-y-4">
    <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
      <BookOpen className="h-6 w-6 text-primary" />
    </div>
    <div>
      <h3 className="text-base font-heading font-bold">{subtopic}</h3>
      <p className="text-sm text-muted-foreground mt-1">
        This summary is being prepared. You can still practise the topic and review related questions while it's getting ready.
      </p>
    </div>
    <div className="flex flex-col gap-2 max-w-xs mx-auto pt-2">
      {onPractice && (
        <Button onClick={onPractice} className="gap-2">
          <ListChecks className="h-4 w-4" /> Practise this topic
        </Button>
      )}
      {onRelated && (
        <Button variant="outline" onClick={onRelated} className="gap-2">
          <BookOpen className="h-4 w-4" /> View related questions
        </Button>
      )}
      {onBack && (
        <Button variant="ghost" onClick={onBack} className="gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to subject
        </Button>
      )}
    </div>
  </div>
);

export default SummaryFallback;
