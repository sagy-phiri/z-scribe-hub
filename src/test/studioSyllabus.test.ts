import { describe, expect, it } from 'vitest';
import outcomes from '@/data/cambridgeMathsOutcomes.json';
import { MATHS_DOMAINS } from '@/lib/examStudio';
describe('official Cambridge 2025–2027 outcome catalogue',()=>{
  it('covers all nine domains for both Core and Extended without fabricated identifiers',()=>{
    for(const tier of ['Core','Extended']) expect(new Set(outcomes.filter(o=>o.tier===tier).map(o=>o.domain))).toEqual(new Set(MATHS_DOMAINS));
    expect(outcomes.every(o=>/^[CE][1-9]\.\d+$/.test(o.code))).toBe(true);
    expect(new Set(outcomes.map(o=>o.code)).size).toBe(outcomes.length);
  });
  it('preserves E2.5 Equations and C1.1 Types of number from the official source',()=>{
    expect(outcomes.find(o=>o.code==='E2.5')?.title).toBe('Equations');
    expect(outcomes.find(o=>o.code==='C1.1')?.title).toBe('Types of number');
  });
});