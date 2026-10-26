/** Preserve syllabus subject keys: Physics and Chemistry are separate video libraries. */
export function buildVideoCoverage(
  points: { subject_key: string }[],
  videos: { subject_key: string }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const point of points) {
    if (!counts.has(point.subject_key)) counts.set(point.subject_key, 0);
  }
  for (const video of videos) {
    const count = counts.get(video.subject_key);
    if (count !== undefined) counts.set(video.subject_key, count + 1);
  }
  return counts;
}

export const videoPlacementKey = (topic: string, subtopic: string) =>
  `${topic.toLowerCase().replace(/[^a-z0-9]/g, "")}|${subtopic.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "")}`;

export function videoSearchQueries(subject: string, name: string, topic: string, subtopic: string): string[] {
  return subject === "mathematics"
    ? [`Cognito IGCSE maths ${subtopic}`, `IGCSE Study Buddy maths ${subtopic}`]
    : [`${name} ${topic} ${subtopic} IGCSE explained`];
}

export function isPreferredVideoSource(subject: string, author: string): boolean {
  if (subject !== "mathematics") return true;
  const name = author.toLowerCase().replace(/[^a-z0-9]/g, "");
  return name === "cognito" || name === "cognitoedu" || name === "igcsestudybuddy";
}

export function remainingVideoSubtopics(work: { count: number; added: number }[], target: number): number {
  return work.filter((item) => item.count + item.added < target).length;
}

export function matchesVideoSubtopic(subtopic: string, title: string): boolean {
  const words = (text: string) => text.toLowerCase().replace(/ordering/g, "order").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const ignored = new Set(["and", "of", "the", "in", "with", "to", "a", "an"]);
  const requested = words(subtopic).filter((word) => !ignored.has(word));
  const offered = words(title);
  return requested.some((word) => offered.some((candidate) => candidate === word || (word.length > 4 && candidate.startsWith(word.slice(0, -1)))));
}