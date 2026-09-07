import { describe, expect, it } from "vitest";
import { getEngineStatus, pickNextSubjectJob } from "@/lib/autonomousQueue";

describe("autonomous engine queue", () => {
  it("prefers the oldest job while maintaining fair subject distribution", () => {
    const jobs = [
      { id: "bio-2", subject: "biology", created_at: "2026-01-01T10:00:00Z", priority: 10 },
      { id: "chem-1", subject: "chemistry", created_at: "2026-01-01T09:00:00Z", priority: 5 },
      { id: "physics-1", subject: "physics", created_at: "2026-01-01T08:00:00Z", priority: 3 },
      { id: "bio-1", subject: "biology", created_at: "2026-01-01T07:00:00Z", priority: 2 },
    ];

    const next = pickNextSubjectJob(jobs);
    expect(next?.subject).toBe("physics");
    expect(next?.id).toBe("physics-1");
  });

  it("reads engine status as paused when Ollama is unavailable", () => {
    expect(getEngineStatus({ running: true, paused_reason: null, ollamaAvailable: false, queueLength: 2 })).toBe("PAUSED — Ollama unavailable");
    expect(getEngineStatus({ running: true, paused_reason: null, ollamaAvailable: true, queueLength: 0 })).toBe("WAITING");
    expect(getEngineStatus({ running: true, paused_reason: null, ollamaAvailable: true, queueLength: 3 })).toBe("RUNNING");
  });
});
