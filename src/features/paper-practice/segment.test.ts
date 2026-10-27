import { describe, it, expect } from 'vitest';
import { segmentLines, splitParts, indexMarkScheme, lookupScheme, type PdfLine } from './pdf';
const L = (text: string, y: number, page = 1, x = 50): PdfLine => ({ text, y, page, x, width: 600, height: 800 });
describe('PaperPractice segmentation', () => {
  const lines = [
    L('1 hour 30 minutes', 20), L('Answer all questions.', 40),
    L('1', 100), L('Fig. 1.1 shows a leaf.', 100, 1, 80), L('(a) Name part A. [1]', 200, 1, 80),
    L('(b) (i) State one function. [1]', 260, 1, 80), L('(ii) Explain why. [2]', 300, 1, 80),
    L('3', 780, 1, 300), // centred page number, not a question
    L('2 Calculate 3 × 4. [1]', 100, 2),
  ];
  it('splits the paper into separate questions, ignoring cover text and page numbers', () => {
    const segs = segmentLines(lines);
    expect(segs.map(s => s.number)).toEqual(['1', '2']);
  });
  it('splits sub-parts and keeps the stem as context', () => {
    const parts = splitParts(segmentLines(lines)[0]);
    expect(parts.map(p => p.label)).toEqual(['1(a)', '1(b)(i)', '1(b)(ii)']);
    expect(parts[2].text).toContain('Fig. 1.1');
    expect(parts[2].ownText).toContain('Explain why');
    expect(parts[0].bottom).toBeLessThan(260);
  });
  it('matches mark-scheme rows by exact part label', () => {
    const map = indexMarkScheme([L('1(a) chloroplast', 100), L('1(b)(i) photosynthesis', 120), L('1(b)(ii) more light ;', 140), L('more energy', 160)]);
    expect(lookupScheme(map, '1(b)(ii)')).toContain('more energy');
    expect(lookupScheme(map, '1(a)')).toBe('chloroplast');
  });
});
