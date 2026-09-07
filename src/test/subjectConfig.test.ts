import { describe, expect, it } from "vitest";
import { getSubjectConfig, normalizeSubjectKey } from "@/lib/subjectConfig";

describe("subject config loader", () => {
  it("normalizes all supported subjects to canonical keys", () => {
    expect(normalizeSubjectKey("Biology")).toBe("biology");
    expect(normalizeSubjectKey("chemistry ")).toBe("chemistry");
    expect(normalizeSubjectKey("PHYSICS")).toBe("physics");
    expect(normalizeSubjectKey("Mathematics")).toBe("mathematics");
  });

  it("uses subject-specific rules and avoids biology-only wording", () => {
    const chemistry = getSubjectConfig("chemistry");
    const biology = getSubjectConfig("biology");

    expect(chemistry.name).toBe("Chemistry");
    expect(chemistry.defaultCommandWords).toContain("explain");
    expect(chemistry.validationRules).toContain("equation balance");
    expect(biology.validationRules).toContain("syllabus alignment");
    expect(chemistry.systemPrompt).not.toContain("Biology");
  });
});
