import { describe, it, expect } from 'vitest';
import { detectSubject } from './model';
describe('detectSubject', () => {
  it('reads codes in Cambridge filenames', () => { expect(detectSubject('0625_w23_qp_42.pdf Calculate the current')).toBe('LGCSE Physical Science (0181)'); expect(detectSubject('0580_s24_qp_42.pdf')).toBe('mathematics'); });
  it('does not count "excellent" or "general" as biology', () => { expect(detectSubject('excellent general calculate voltage')).toBe('LGCSE Physical Science (0181)'); });
});
