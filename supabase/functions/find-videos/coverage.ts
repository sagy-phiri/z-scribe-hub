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