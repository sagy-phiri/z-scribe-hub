import { describe, it, expect } from 'vitest';
import { segmentLines, splitParts, indexMarkScheme, lookupScheme, linesToMarkdown, type PdfLine } from './pdf';
const L = (text: string, y: number, page = 1, cells?: PdfLine['cells']): PdfLine => ({ text, y, page, height: 842, x: 50, width: 595, cells });

describe('paper segmentation rules', () => {
  it('accepts skipped question numbers but ignores dates and sums', () => {
    const segs = segmentLines([L('1 Name the organ.', 10), L('12 June 2026', 20), L('3 State the unit.', 30), L('4 + 5 = 9', 40)]);
    expect(segs.map(s => s.number)).toEqual(['1', '3']);
  });
  it('splits a), i) and (A) style parts', () => {
    const [seg] = segmentLines([L('2 A plant.', 10), L('a) Name it. [1]', 20), L('b) Intro', 30), L('i) First [1]', 40), L('(ii) Second', 50), L('(A) Deep [1]', 60)]);
    expect(splitParts(seg).map(p => p.label)).toEqual(['2(a)', '2(b)(i)', '2(b)(ii)(A)']);
  });
  it('maps subpart scheme rows without dumping the whole question', () => {
    const map = indexMarkScheme([L('1(a) mitochondria 1', 10), L('1(b)(i) glucose 1', 20), L('(ii) oxygen 1', 30)]);
    expect(lookupScheme(map, '1(b)(ii)')).toBe('oxygen 1');
    expect(lookupScheme(map, '1(c)')).toBe('');
  });
  it('detects an uncaptioned numeric grid', () => {
    const c = (...t: string[]) => t.map((text, k) => ({ x: 50 + k * 80, text, width: 20 }));
    const md = linesToMarkdown([L('x y', 10, 1, c('x', 'y')), L('1 3', 20, 1, c('1', '3')), L('2 5', 30, 1, c('2', '5'))]);
    expect(md).toContain('| x | y |');
  });
});
