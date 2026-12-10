import { beforeEach, describe, expect, it } from "vitest";
import { queueAttempt, readPendingAttempts } from "@/services/attempts";

describe("attempt queue", () => {
  beforeEach(() => localStorage.clear());

  it("queues and reads pending attempts", () => {
    queueAttempt({
      source: "practice",
      questionRef: "question-1",
      subjectKey: "biology",
      topicId: "enzymes",
      subtopic: "Effect of temperature",
      marksAwarded: 2,
      marksMax: 3,
      isCorrect: true,
      answer: "An enzyme speeds up reactions",
      feedback: { feedback: "Good" },
    });

    const queue = readPendingAttempts();
    expect(queue).toHaveLength(1);
    expect(queue[0].subjectKey).toBe("biology");
  });
});
