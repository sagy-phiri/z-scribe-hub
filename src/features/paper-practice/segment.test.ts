import { describe, it, expect } from 'vitest';
import { segmentLines, splitParts, indexMarkScheme, indexMarkSchemeMarks, lookupScheme, linesToMarkdown, type PdfLine } from './pdf';
const L = (text: string, y: number, page = 1, x = 50): PdfLine => ({ text, y, page, x, width: 600, height: 800 });
describe('PaperPractice segmentation', () => {
  it('recognises an adjacent question number and separates c from previous roman parts', () => {
    const segments = segmentLines([L('1 Substances travel across membranes.', 70), L('(b)(i) Describe the results. [2]', 110), L('(ii) Predict the effect. [2]', 150), L('(c) Describe plant cells. [3]', 200), L('2(a)(i) Name the enzyme. [1]', 300)]);
    expect(segments.map(s => s.number)).toEqual(['1', '2']);
    const parts = splitParts(segments[0]);
    expect(parts.map(p => p.label)).toEqual(['1(b)(i)', '1(b)(ii)', '1(c)']);
    expect(parts[1].text).not.toContain('plant cells');
    expect(parts[2].text).not.toContain('Predict');
    expect(splitParts(segments[1])[0].label).toBe('2(a)(i)');
  });
  it('keeps ratio and time values in their original table columns', () => {
    const row = (text: string, y: number, values: string[]) => ({ ...L(text, y), cells: values.map((text, i) => ({ x: [80, 230, 390][i], text, width: 50 })) });
    const markdown = linesToMarkdown([L('Table 1.1', 100), row('cube surface area : volume ratio time taken / s', 120, ['cube', 'surface area : volume ratio', 'time taken / s']), row('A 6 : 1 15.2', 140, ['A', '6 : 1', '15.2']), row('B 3 : 1 28.5', 160, ['B', '3 : 1', '28.5'])]);
    expect(markdown).toContain('| A | 6 : 1 | 15.2 |');
    expect(markdown).toContain('| B | 3 : 1 | 28.5 |');
    expect(markdown).toContain('| cube | surface area : volume ratio | time taken / s |');
  });
  it('retains blank completion-table cells without inventing answers', () => {
    const header = { ...L('large molecule small molecules', 120), cells: [{ x: 80, text: 'large molecule', width: 90 }, { x: 300, text: 'small molecules', width: 100 }] };
    const rows = ['glycogen', 'cellulose'].map((text, i) => ({ ...L(text, 140 + i * 20), cells: [{ x: 80, text, width: 60 }] }));
    expect(linesToMarkdown([L('Table 2.1', 100), header, ...rows])).toContain('| glycogen |  |');
  });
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
  it('reads marks from the scheme marks column and excludes repeated page furniture', () => {
    const header = { ...L('Question Answer Marks Guidance', 80), cells: [
      { x: 30, text: 'Question', width: 40 },
      { x: 100, text: 'Answer', width: 40 },
      { x: 200, text: 'Marks', width: 30 },
      { x: 260, text: 'Guidance', width: 50 },
    ] };
    const answer = { ...L('1 (a) Define osmosis. ; 2 Explanation of marking', 100), cells: [
      { x: 30, text: '1 (a)', width: 35 },
      { x: 100, text: 'Define osmosis. ;', width: 70 },
      { x: 210, text: '2 Explanation of marking', width: 100 },
    ] };
    const numberedAnswer = { ...L('1 reduction in genetic variation ;', 110, 1, 127), cells: [
      { x: 127, text: '1', width: 8 },
      { x: 149, text: 'reduction in genetic variation ;', width: 140 },
    ] };
    const lines = [header, answer, numberedAnswer, L('0610 / 42 Cambridge IGCSE – Mark Scheme February/March 2025', 120)];
    expect(indexMarkSchemeMarks(lines).get('1(a)')).toBe(2);
    expect(lookupScheme(indexMarkScheme(lines), '1(a)')).toContain('Define osmosis. ; 2 Explanation of marking');
    expect(lookupScheme(indexMarkScheme(lines), '1(a)')).toContain('reduction in genetic variation');
    expect(lookupScheme(indexMarkScheme(lines), '1(a)')).not.toContain('Cambridge IGCSE');
  });
});
