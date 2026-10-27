import { expect, it } from 'vitest';
import { moleculeClassification, validClassification } from './model';
it('classifies carbohydrate elements under biological molecules rather than balanced diet', () => {
  const category = moleculeClassification('biology', '(b) Starch is a carbohydrate. State the elements that are in all carbohydrates.');
  expect(category).toEqual({ topic: 'Biological Molecules', subtopic: 'Chemical Elements in Biological Molecules' });
  expect(validClassification('biology', category?.topic ?? '', category?.subtopic ?? '')).toBe(true);
});
it('rejects subtopics from another topic and fabricated syllabus categories', () => {
  expect(validClassification('biology', 'Animal Nutrition', 'Osmosis')).toBe(false);
  expect(validClassification('biology', 'Invented', 'Invented')).toBe(false);
  expect(validClassification('biology', 'Animal Nutrition', 'Balanced Diet')).toBe(true);
});
it('does not relabel a food test or a different subject as molecular composition', () => {
  expect(moleculeClassification('biology', 'Describe the iodine test for starch.')).toBeUndefined();
  expect(moleculeClassification('chemistry', 'Name the elements in all carbohydrates.')).toBeUndefined();
});