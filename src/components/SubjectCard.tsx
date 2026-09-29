import { useState } from "react";
import { Subject } from "@/data/subjects";

import { ChevronRight, ChevronDown } from "lucide-react";
interface SubjectCardProps {
  subjectKey: string;
  subject: Subject;
  onTopicClick: (subject: string, topic: string, topicId: string, subtopic: string) => void;
}

const SubjectCard = ({ subject, onTopicClick }: SubjectCardProps) => {
  const [expanded, setExpanded] = useState(false);
  const [openTopic, setOpenTopic] = useState<string | null>(null);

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
          {subject.topics.map((topic) => {
            const open = openTopic === topic.id;
            return (
              <div key={topic.id} className="mt-2">
                <button
                  onClick={() => setOpenTopic(open ? null : topic.id)}
                  className="w-full flex items-center justify-between py-3 px-3 rounded-lg border border-transparent hover:border-primary/20 hover:bg-primary/5 transition-colors text-sm text-left"
                >
                  <span>
                    <span className="block font-medium text-card-foreground">{topic.name}</span>
                    <span className="block text-xs text-muted-foreground mt-0.5">{topic.subtopics.length} subtopics</span>
                  </span>
                  {open ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
                </button>
                {open && (
                  <div className="ml-3 pl-3 border-l border-border space-y-1 py-1">
                    {topic.subtopics.map((st) => (
                      <button
                        key={st}
                        onClick={() => onTopicClick(subject.name, topic.name, topic.id, st)}
                        className="w-full flex items-center justify-between py-2 px-3 rounded-lg hover:bg-primary/5 text-sm text-left text-card-foreground"
                      >
                        <span>{st}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SubjectCard;
