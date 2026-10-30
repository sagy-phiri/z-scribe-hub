import { describe, it, expect } from 'vitest';
import { detectSubject } from './model';
describe('detectSubject', () => {
  it('uses the syllabus code', () => { expect(detectSubject('Cambridge IGCSE 0580/42 June')).toBe('mathematics'); expect(detectSubject('0610/41')).toBe('biology'); });
  it('falls back to subject words', () => { expect(detectSubject('Prepare the trial balance and ledger debit entries')).toBe('accounting'); });
});
