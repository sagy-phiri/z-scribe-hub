import { expect, it } from 'vitest';
import { mathsStandard } from '../../supabase/functions/assessment-engine/maths-standard';
it('applies mathematical rather than biology-style commissioning only to Mathematics',()=>{
  expect(mathsStandard('mathematics')).toContain('method (M), accuracy (A) and independent (B)');
  expect(mathsStandard('biology')).toBe('');
});