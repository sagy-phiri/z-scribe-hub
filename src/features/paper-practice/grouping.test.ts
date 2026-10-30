import { describe, expect, it } from 'vitest';
import { groupBySubtopic } from './presentation';
const p = { id: 'p1' };
describe('groupBySubtopic', () => {
  it('separates parts of one question that belong to different subtopics', () => {
    const g = groupBySubtopic([{ number: '1(a)(i)', subtopic: 'Enzymes', paper: p }, { number: '1(a)(ii)', subtopic: 'Diffusion', paper: p }]);
    expect(g.length).toBe(2);
  });
  it('keeps consecutive parts of one question together when they share a subtopic', () => {
    const g = groupBySubtopic([{ number: '1(a)(i)', subtopic: 'Enzymes', paper: p }, { number: '1(a)(ii)', subtopic: 'Enzymes', paper: p }, { number: '2(a)', subtopic: 'Enzymes', paper: p }]);
    expect(g.map(x => x.length)).toEqual([2, 1]);
  });
});
