import { expect, it } from 'vitest';
import {
  compactQuestionText,
  compactSyllabusPoints,
  MAX_COMPACT_SYLLABUS_CHARS,
} from '../../../supabase/functions/_shared/paper-practice-classification.ts';

it('sends only bounded compact syllabus code/title pairs, prioritizing relevant objectives', () => {
  const points = Array.from({ length: 400 }, (_, index) => ({
    code: `biology.topic.${index}`,
    topic: `Topic ${index}`,
    subtopic: `Subtopic ${index}`,
    objective: `Describe process ${index} in detail, for example additional background and examples.`,
  }));
  points.push({
    code: 'biology.cells.mitosis',
    topic: 'Cell Division',
    subtopic: 'Mitosis',
    objective: 'Explain the stages of mitosis and their purpose.',
  });

  const compact = compactSyllabusPoints(points, [{ text: 'Explain mitosis', markScheme: 'Cell division' }]);

  expect(compact[0]).toContain('biology.cells.mitosis:');
  expect(compact.join(' ').length).toBeLessThanOrEqual(MAX_COMPACT_SYLLABUS_CHARS);
  expect(compact.every(point => /^[^:]+: /.test(point))).toBe(true);
});

it('normalizes and truncates each question evidence field to 800 characters', () => {
  expect(compactQuestionText(`Question\u0000 ${'x'.repeat(1000)}`)).toHaveLength(800);
  expect(compactQuestionText('Part one\n\nPart two')).toBe('Part one Part two');
});
