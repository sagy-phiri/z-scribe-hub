export type QueueJob = {
  id: string;
  subject: string;
  created_at: string;
  priority?: number;
};

export type EngineStatusInput = {
  running: boolean;
  paused_reason?: string | null;
  ollamaAvailable: boolean;
  queueLength: number;
};

export function pickNextSubjectJob(jobs: QueueJob[]): QueueJob | null {
  if (!jobs.length) return null;

  const counts = new Map<string, number>();
  for (const job of jobs) {
    counts.set(job.subject, (counts.get(job.subject) ?? 0) + 1);
  }

  const minCount = Math.min(...Array.from(counts.values()));
  const candidates = jobs.filter((job) => (counts.get(job.subject) ?? 0) === minCount);

  return candidates.sort((a, b) => {
    const aPriority = Number(a.priority ?? 0);
    const bPriority = Number(b.priority ?? 0);
    if (aPriority !== bPriority) return aPriority - bPriority;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  })[0] ?? null;
}

export function getEngineStatus(input: EngineStatusInput): string {
  if (!input.running) return "PAUSED";
  if (!input.ollamaAvailable) return "PAUSED — Ollama unavailable";
  if (input.queueLength === 0) return "WAITING";
  return "RUNNING";
}
