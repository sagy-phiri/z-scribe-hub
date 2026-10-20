import { describe, expect, it } from "vitest";
import { buildVideoCoverage } from "../../supabase/functions/find-videos/coverage";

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