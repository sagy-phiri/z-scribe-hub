import { describe, expect, it } from "vitest";
import { EXAM_SYLLABI, MATHS_DOMAINS, getPaper, DEFAULT_COMMISSION, validAoSplit, runMathQa, EMPTY_QA, readExamMetadata, encodeExamMetadata, EMPTY_VERIFICATION } from "@/lib/examStudio";
describe("exam commissioning rules", () => {
  it("0580 has Core/Extended non-calculator papers 1/2 and calculator papers 3/4", () => {
    expect(EXAM_SYLLABI["0580"].papers.map(p => [p.id, p.tier, p.calculator])).toEqual([["1", "Core", "Not permitted"], ["2", "Extended", "Not permitted"], ["3", "Core", "Permitted"], ["4", "Extended", "Permitted"]]);
  });
  it("0178 has Core Paper 1 and Extended Paper 2", () => {
    expect(EXAM_SYLLABI["0178"].papers.map(p => [p.id, p.tier])).toEqual([["1", "Core"], ["2", "Extended"]]);
    expect(getPaper({ ...DEFAULT_COMMISSION, syllabus: "0178", paper: "4" })).toBeUndefined();
  });
  it("keeps all nine required mathematical domains", () => expect(MATHS_DOMAINS).toEqual(["Number", "Algebra & Graphs", "Coordinate Geometry", "Geometry", "Mensuration", "Trigonometry", "Vectors & Transformations", "Probability", "Statistics"]));
  it("enforces AO1 40–50% and complementary AO2 50–60%", () => { expect(validAoSplit(40)).toBe(true); expect(validAoSplit(50)).toBe(true); expect(validAoSplit(39)).toBe(false); expect(validAoSplit(51)).toBe(false); });
  it("rejects a negative real-square-root radicand", () => expect(runMathQa({ ...EMPTY_QA, radicand: "-4" }, "exact")[1].status).toBe("fail"));
  it("checks three significant figures", () => { expect(runMathQa({ ...EMPTY_QA, raw: "1234.56", rounded: "1230" }, "3sf")[2].status).toBe("pass"); expect(runMathQa({ ...EMPTY_QA, raw: "1234.56", rounded: "1235" }, "3sf")[2].status).toBe("fail"); });
  it("checks symbolic identities without claiming missing evidence passed", () => { expect(runMathQa({ ...EMPTY_QA, left: "2*(x+1)", right: "2*x+2" }, "exact")[0].status).toBe("pass"); expect(runMathQa(EMPTY_QA, "exact")[0].status).toBe("pending"); });
  it("retains legacy skill text when storing a packet", () => { const m = { commission: DEFAULT_COMMISSION, verification: EMPTY_VERIFICATION, qa: EMPTY_QA, originalSkill: "algebra" }; expect(readExamMetadata(encodeExamMetadata(m))?.originalSkill).toBe("algebra"); expect(readExamMetadata("legacy text")).toBeNull(); });
});