import { supabase } from "@/integrations/supabase/client";

export interface UnifiedChapterItem {
  id: string;
  code: string;
  definition: string;
  outcome: string;
  sourceText: string;
  sortOrder: number;
}

export interface UnifiedChapter {
  subjectKey: string;
  topicId: string;
  subtopic: string;
  items: UnifiedChapterItem[];
}

type ContentPointRow = {
  id: string;
  code: string;
  content_point_text: string;
  objective_text: string | null;
  sort_order: number;
};

export const toUnifiedChapter = (
  subjectKey: string,
  topicId: string,
  subtopic: string,
  rows: ContentPointRow[],
): UnifiedChapter => ({
  subjectKey,
  topicId,
  subtopic,
  items: rows
    .map((row) => {
      const definition = row.content_point_text.trim();
      const outcome = row.objective_text?.trim() || "";
      return {
        id: row.id,
        code: row.code,
        definition,
        outcome,
        sourceText: [definition, outcome].filter(Boolean).join(" "),
        sortOrder: row.sort_order,
      };
    })
    .filter((item) => item.sourceText.length > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code)),
});

export async function loadUnifiedChapter(
  subjectKey: string,
  topicId: string,
  subtopic: string,
): Promise<UnifiedChapter> {
  const { data, error } = await supabase
    .from("syllabus_content_points")
    .select("id, code, content_point_text, objective_text, sort_order")
    .eq("subject_key", subjectKey)
    .eq("topic_id", topicId)
    .eq("subtopic", subtopic)
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw error;

  return toUnifiedChapter(subjectKey, topicId, subtopic, (data || []) as ContentPointRow[]);
}

export async function loadUnifiedTopic(
  subjectKey: string,
  topicId: string,
  topicName: string,
): Promise<UnifiedChapter> {
  const { data, error } = await supabase
    .from("syllabus_content_points")
    .select("id, code, content_point_text, objective_text, sort_order")
    .eq("subject_key", subjectKey)
    .eq("topic_id", topicId)
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw error;

  return toUnifiedChapter(subjectKey, topicId, topicName, (data || []) as ContentPointRow[]);
}

const SUBJECT_KEYS_BY_NAME: Record<string, string> = {
  biology: "biology",
  mathematics: "mathematics",
  physics: "physics",
  chemistry: "chemistry",
  "lgcse physical science (0181)": "LGCSE Physical Science (0181)",
};

export async function loadUnifiedChapterByNames(
  subject: string,
  topic: string,
  subtopic: string,
): Promise<UnifiedChapter> {
  const subjectKey = SUBJECT_KEYS_BY_NAME[subject.trim().toLowerCase()] || subject.trim();
  const { data, error } = await supabase
    .from("syllabus_content_points")
    .select("id, code, content_point_text, objective_text, sort_order, topic_id")
    .eq("subject_key", subjectKey)
    .eq("subtopic", subtopic)
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw error;

  const rows = (data || []) as (ContentPointRow & { topic_id: string })[];
  const topicId = rows[0]?.topic_id || topic;
  return toUnifiedChapter(subjectKey, topicId, subtopic, rows);
}