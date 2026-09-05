import { describe, expect, it } from "vitest";
import { toUnifiedChapter } from "@/lib/syllabusChapters";
import { buildLocalSummary } from "@/lib/localSummaryEngine";

describe("local syllabus summary engine", () => {
  it("combines definitions and outcomes into one ordered chapter block", () => {
    const chapter = toUnifiedChapter("biology", "classification", "Living organisms", [
      {
        id: "second",
        code: "1b",
        content_point_text: "define classification",
        objective_text: "explain how groups are organised",
        sort_order: 2,
      },
      {
        id: "first",
        code: "1a",
        content_point_text: "list characteristics",
        objective_text: null,
        sort_order: 1,
      },
    ]);

    expect(chapter.items.map((item) => item.code)).toEqual(["1a", "1b"]);
    expect(chapter.items[1].sourceText).toBe("define classification explain how groups are organised");
  });

  it("formats a chapter without external AI calls", () => {
    const summary = buildLocalSummary({
      subjectKey: "mathematics",
      topicId: "number",
      subtopic: "Types of Number",
      items: [{
        id: "1",
        code: "N1",
        definition: "define prime numbers",
        outcome: "identify prime factors",
        sourceText: "define prime numbers identify prime factors",
        sortOrder: 0,
      }],
    });

    expect(summary?.generated_by_provider).toBe("local");
    expect(summary?.key_definitions).toHaveLength(1);
    expect(summary?.active_recall[0].answer).toContain("prime factors");
    expect(summary?.mini_practice[0].marking_points).toEqual([
      "define prime numbers identify prime factors",
    ]);
  });
});