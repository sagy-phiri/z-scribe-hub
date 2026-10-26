import { describe, expect, it } from "vitest";
import { buildVideoCoverage, videoSearchQueries, isPreferredVideoSource, remainingVideoSubtopics, videoPlacementKey, matchesVideoSubtopic } from "../../supabase/functions/find-videos/coverage";

describe("autonomous science video coverage", () => {
  it("keeps Physics and Chemistry separate and counts their existing clips", () => {
    const counts = buildVideoCoverage(
      [{ subject_key: "physics" }, { subject_key: "chemistry" }, { subject_key: "physics" }],
      [{ subject_key: "physics" }, { subject_key: "physics" }, { subject_key: "chemistry" }, { subject_key: "physicalScience" }],
    );
    expect([...counts.entries()]).toEqual([["physics", 2], ["chemistry", 1]]);
    expect(counts.has("physicalScience")).toBe(false);
  });
});

describe("Maths video discovery", () => {
  it("rejects unrelated search results even from a preferred channel", () => {
    expect(matchesVideoSubtopic("Ordering", "GCSE Maths - Reverse Percentages")).toBe(false);
    expect(matchesVideoSubtopic("Ordering", "How to use BODMAS (Order of Operations)")).toBe(true);
  });
  it("searches Cognito IGCSE maths", () => {
    expect(videoSearchQueries("mathematics", "Mathematics", "number", "Fractions")[0]).toBe("Cognito IGCSE maths Fractions");
  });
  it("searches IGCSE Study Buddy", () => {
    expect(videoSearchQueries("mathematics", "Mathematics", "number", "Fractions")[1]).toBe("IGCSE Study Buddy maths Fractions");
    expect(isPreferredVideoSource("mathematics", "IGCSE Study Buddy")).toBe(true);
    expect(isPreferredVideoSource("mathematics", "Random Tutor")).toBe(false);
  });
  it("does not mark attempted but unfilled subtopics complete", () => {
    expect(remainingVideoSubtopics([{ count: 0, added: 0 }, { count: 1, added: 1 }, { count: 1, added: 2 }], 3)).toBe(2);
  });
  it("keeps matching scoped to a topic rather than the whole subject", () => {
    expect(videoPlacementKey("sets", "Venn Diagrams")).not.toBe(videoPlacementKey("statistics", "Venn Diagrams"));
  });
});