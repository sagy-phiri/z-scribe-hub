import { describe, it, expect } from 'vitest';
import { PAPER_SUBJECTS, salvageJson, classificationSchema, gradeSchema, taxonomy, detectSubject } from './model';
import { subjects as appSubjects } from '@/data/subjects';
import { segmentLines } from './pdf';
import { compactQuestionForClassification } from './engine';
describe('PaperPractice rules', () => {
  it('keeps the existing syllabus codes and exposes every app subject', () => {
    const subjectCodes = new Map(PAPER_SUBJECTS.map(s => [s.key, s.codes]));
    expect(['biology', 'LGCSE Physical Science (0181)', 'mathematics', 'geography', 'englishLanguage', 'agriculture', 'accounting'].map(key => subjectCodes.get(key)))
      .toEqual(['0610 / 0180', '0181', '0580 / 0178', '0183', '0175', '0179', '0187']);
    expect(new Set(PAPER_SUBJECTS.map(s => s.key))).toEqual(new Set(Object.keys(appSubjects)));
    for (const subject of PAPER_SUBJECTS) expect(taxonomy(subject.key).length).toBeGreaterThan(0);
  });
  it('detects explicitly named subjects that are not in the legacy hint list', () => {
    expect(detectSubject('French syllabus paper')).toBe('french');
    expect(detectSubject('Business Studies examination')).toBe('businessStudies');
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
      id: '1', topic: 'Cells', subtopic: 'Cell structure', contentPointCode: 'biology.cells.1',
      contentPoint: 'Identify cell structures',
    }] }).success).toBe(true);
    expect(classificationSchema.safeParse({ questions: [{
      id: '1', topic: 'Cells', subtopic: 'Cell structure', contentPoint: 'Identify cell structures',
    }] }).success).toBe(false);
    expect(classificationSchema.safeParse({ questions: [] }).success).toBe(false);
    expect(gradeSchema.safeParse({ awarded: -1, maximum: 2, credited: [], missing: [], feedback: '' }).success).toBe(false);
  });
  it('accepts classification batches of up to four question parts', () => {
    const makeQuestion = (id: string) => ({
      id, topic: 'Cells', subtopic: 'Cell structure', contentPointCode: 'biology.cells.1',
      contentPoint: 'Identify cell structures',
    });
    expect(classificationSchema.safeParse({
      questions: Array.from({ length: 4 }, (_, index) => makeQuestion(String(index))),
    }).success).toBe(true);
    expect(classificationSchema.safeParse({
      questions: Array.from({ length: 5 }, (_, index) => makeQuestion(String(index))),
    }).success).toBe(false);
  });
  it('preserves long question and mark-scheme text within the API request limits', () => {
    const compact = compactQuestionForClassification({
      id: 'q1',
      number: '1(a)',
      text: 'Q'.repeat(25000),
      page: 1,
      marks: 2,
      topic: '',
      subtopic: '',
      contentPoint: '',
      markScheme: 'M'.repeat(19000),
      modelAnswer: '',
      figure: false,
      classified: false,
    });
    expect(compact.text).toHaveLength(24000);
    expect(compact.markScheme).toHaveLength(18000);
    expect(compact).toMatchObject({ number: '1(a)', page: 1 });
  });
});
