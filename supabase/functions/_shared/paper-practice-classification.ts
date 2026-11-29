type SyllabusPoint = { code: string; topic: string; subtopic: string; objective: string };
type QuestionEvidence = { text: string; markScheme: string };

export const MAX_COMPACT_SYLLABUS_CHARS = 12000;

export function compactQuestionText(value: string) {
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
}

export function compactSyllabusPoints(points: SyllabusPoint[], questions: QuestionEvidence[]) {
  const questionTerms = new Set(
    questions.flatMap(question => `${question.text} ${question.markScheme}`.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []),
  );
  const candidates = points.map((point, index) => {
    const title = `${point.topic} > ${point.subtopic} - ${point.objective}`
      .replace(/\b(?:for example|e\.g\.|such as)\b[\s\S]*$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    const pair = `${point.code}: ${title}`;
    const terms = title.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
    const score = new Set(terms.filter(term => questionTerms.has(term))).size;
    return { pair, score, index };
  }).sort((a, b) => b.score - a.score || a.index - b.index);

  const selected: string[] = [];
  let totalChars = 0;
  for (const candidate of candidates) {
    const nextChars = candidate.pair.length + (selected.length ? 1 : 0);
    if (totalChars + nextChars > MAX_COMPACT_SYLLABUS_CHARS) continue;
    selected.push(candidate.pair);
    totalChars += nextChars;
  }
  return selected;
}
