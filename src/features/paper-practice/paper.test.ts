import { describe, it, expect } from 'vitest';
import { PAPER_SUBJECTS, salvageJson, classificationSchema, gradeSchema, taxonomy } from './model';
import { segmentLines } from './pdf';
describe('PaperPractice rules', () => {
  it('supports the requested seven syllabus groups and codes', () => {
    expect(PAPER_SUBJECTS.map(s => s.codes)).toEqual(['0610 / 0180', '0181', '0580 / 0178', '0183', '0175', '0179', '0187']);
    for (const s of PAPER_SUBJECTS) expect(taxonomy(s.key).length).toBeGreaterThan(0);
  });
  it('salvages fenced or wrapped JSON without losing escaped braces', () => {
    expect(salvageJson('Here is the result: {"text":"{x}","marks":2,} End.')).toEqual({ text: '{x}', marks: 2 });
    expect(() => salvageJson('{"questions":[')).toThrow();
  });
  it('keeps question subparts together and indexes original pages', () => {
    const lines = [
      { text: '1 Define osmosis. [2]', page: 1, y: 70, height: 800 },
      { text: '(a) Explain the result. [3]', page: 1, y: 100, height: 800 },
      { text: '2 Fig. 2 shows a cell. [4]', page: 2, y: 80, height: 800 },
    ];
    const segments = segmentLines(lines);
    expect(segments).toHaveLength(2); expect(segments[0].text).toContain('(a)'); expect(segments[1].page).toBe(2);
  });
  it('accepts compact classifications without copying source mark schemes', () => {
    expect(classificationSchema.safeParse({ questions: [{
      id: '1', topic: 'Cells', subtopic: 'Cell structure', contentPoint: 'Identify cell structures',
    }] }).success).toBe(true);
    expect(classificationSchema.safeParse({ questions: [] }).success).toBe(false);
    expect(gradeSchema.safeParse({ awarded: -1, maximum: 2, credited: [], missing: [], feedback: '' }).success).toBe(false);
  });
});
