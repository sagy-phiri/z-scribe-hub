import type { UnifiedChapter } from "@/lib/syllabusChapters";

export interface LocalSummary {
  title: string;
  hook: string;
  big_idea: string;
  simple_explanation: { heading: string; body: string }[];
  key_definitions: { term: string; definition: string }[];
  real_life_uses: { title: string; description: string }[];
  career_connections: { career: string; why: string }[];
  exam_keywords: string[];
  say_this_not_that: { dont_say: string; say_instead: string; why_it_scores: string }[];
  common_mistakes: string[];
  memory_tricks: { type: string; trick: string; explanation: string }[];
  active_recall: { prompt: string; answer: string }[];
  mini_practice: { question: string; marks: number; model_answer: string; marking_points: string[] }[];
  quick_recap: { remember: string[]; use_these_words: string[]; avoid: string };
  exam_tips: string[];
  quick_revision_checklist: string[];
  listen_script: string;
  read_time_minutes: number;
  status: "ai_generated";
  generated_by_provider: "local";
  generated_by_model: "syllabus-parser";
}

const cleanSentence = (value: string) => value.replace(/^[-*\u2022\s]+/, "").trim().replace(/[.;:]+$/, "");

const termFrom = (text: string, code: string) => {
  const colon = text.indexOf(":");
  if (colon > 0 && colon < 80) return text.slice(0, colon).trim();
  const words = text.split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
  return words || code;
};

export function buildLocalSummary(chapter: UnifiedChapter): LocalSummary | null {
  if (chapter.items.length === 0) return null;

  const definitions = chapter.items.map((item) => ({
    term: termFrom(item.definition, item.code),
    definition: cleanSentence(item.sourceText),
  }));
  const explanations = chapter.items.map((item) => ({ heading: item.code, body: item.sourceText }));
  const recall = chapter.items.map((item) => ({
    prompt: `What should you remember about ${termFrom(item.definition, item.code)}?`,
    answer: item.sourceText,
  }));
  const keywords = Array.from(new Set(
    chapter.items.flatMap((item) => item.sourceText.match(/\b[A-Za-z][A-Za-z-]{4,}\b/g) || []),
  )).slice(0, 12);
  const allText = chapter.items.map((item) => item.sourceText).join(" ");

  return {
    title: chapter.subtopic,
    hook: `Build your ${chapter.subtopic} knowledge from the exact syllabus points.`,
    big_idea: `This chapter is a connected set of ${chapter.items.length} syllabus point${chapter.items.length === 1 ? "" : "s"}.`,
    simple_explanation: explanations,
    key_definitions: definitions,
    real_life_uses: [],
    career_connections: [],
    exam_keywords: keywords,
    say_this_not_that: [],
    common_mistakes: ["Do not memorise a heading without explaining the complete syllabus point."],
    memory_tricks: [{ type: "Sequence", trick: chapter.items.map((item) => item.code).join(" -> "), explanation: "Use the syllabus codes to recall the chapter in order." }],
    active_recall: recall,
    mini_practice: [{
      question: `Write a short revision answer covering ${chapter.subtopic}.`,
      marks: Math.min(6, chapter.items.length),
      model_answer: allText,
      marking_points: chapter.items.map((item) => item.sourceText),
    }],
    quick_recap: { remember: chapter.items.map((item) => item.sourceText), use_these_words: keywords, avoid: "Vague answers that omit the stated outcome." },
    exam_tips: ["Use the exact syllabus wording, then add a clear explanation or example."],
    quick_revision_checklist: chapter.items.map((item) => `${item.code}: ${item.sourceText}`),
    listen_script: `${chapter.subtopic}. ${allText}`,
    read_time_minutes: Math.max(1, Math.ceil(allText.split(/\s+/).length / 180)),
    status: "ai_generated",
    generated_by_provider: "local",
    generated_by_model: "syllabus-parser",
  };
}