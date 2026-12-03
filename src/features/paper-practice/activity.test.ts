import { describe, expect, it } from 'vitest';
import { PaperServiceError, shouldPauseSorting, sortingPercent } from './activity';

describe('honest PaperPractice progress', () => {
  it('does not count failed or merely attempted parts as sorted', () => {
    expect(sortingPercent(0, 4)).toBe(0);
    expect(sortingPercent(1, 4)).toBe(25);
    expect(sortingPercent(4, 4)).toBe(100);
  });
  it('pauses the paper on a resource failure instead of continuing every batch', () => {
    expect(shouldPauseSorting(new PaperServiceError('Resource limit', 546))).toBe(true);
    expect(shouldPauseSorting(new PaperServiceError('Invalid classification', 502))).toBe(false);
  });
});