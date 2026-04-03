import { useState } from "react";
import { Subject } from "@/data/subjects";
import { ChevronRight, ChevronDown } from "lucide-react";
import SubtopicVideoRow from "@/components/SubtopicVideoRow";

interface SubjectCardProps {
  subjectKey: string;
  subject: Subject;
  onSubtopicClick: (subject: string, topic: string, subtopic: string) => void;
}

const SubjectCard = ({ subjectKey, subject, onSubtopicClick }: SubjectCardProps) => {
  const [expanded, setExpanded] = useState(false);
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null);

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden transition-all">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-4 hover:bg-secondary/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">{subject.icon}</span>
          <span className="font-heading font-semibold text-card-foreground">{subject.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{subject.topics.length} topics</span>
          {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border px-4 pb-4">
          {subject.topics.map((topic) => (
            <div key={topic.id} className="mt-2">
              <button
                onClick={() => setExpandedTopic(expandedTopic === topic.id ? null : topic.id)}
                className="w-full flex items-center justify-between py-2 px-3 rounded-lg hover:bg-secondary/50 transition-colors text-sm"
              >
                <span className="font-medium text-card-foreground">{topic.name}</span>
                {expandedTopic === topic.id ? (
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-3 w-3 text-muted-foreground" />
                )}
              </button>

              {expandedTopic === topic.id && (
                <div className="ml-4 mt-1 space-y-1">
                  {topic.subtopics.map((subtopic) => (
                    <div key={subtopic}>
                      <button
                        onClick={() => onSubtopicClick(subject.name, topic.name, subtopic)}
                        className="w-full text-left py-1.5 px-3 text-sm text-muted-foreground hover:text-primary hover:bg-primary/5 rounded-md transition-colors"
                      >
                        {subtopic}
                      </button>
                      <SubtopicVideoRow
                        subjectKey={subjectKey}
                        topicId={topic.id}
                        subtopic={subtopic}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SubjectCard;
