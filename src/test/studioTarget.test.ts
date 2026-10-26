import { describe, expect, it } from 'vitest';
import { generationScope } from '../../supabase/functions/autonomous-orchestrator/target';
describe('explicit studio autonomous target', () => {
  it('retains all Mathematics syllabus points across chained ticks without a requested topic', () => {
    expect(generationScope('', 'mathematics')).toBe('mathematics');
  });
  it('rotates across every subject when no target is configured', () => {
    expect(generationScope('', null)).toBe('');
  });
  it('allows an explicit one-off subject without changing the saved target', () => {
    expect(generationScope('biology', 'mathematics')).toBe('biology');
  });
});