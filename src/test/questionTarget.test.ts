import { describe, expect, it } from 'vitest';
import { boundedQuestionChain, remainingQuestionSlots } from '../../supabase/functions/assessment-engine/question-target';

describe('autonomous question target', () => {
  it('stops when the configured target is reached', () => {
    expect(remainingQuestionSlots(3, 3)).toBe(0);
    expect(remainingQuestionSlots(3, 7)).toBe(0);
  });
  it('counts pending QA questions as reserved and fills only the deficit', () => {
    expect(remainingQuestionSlots(3, 2)).toBe(1);
    expect(boundedQuestionChain(['a', 'b', 'c'], 1)).toEqual(['a']);
  });
});