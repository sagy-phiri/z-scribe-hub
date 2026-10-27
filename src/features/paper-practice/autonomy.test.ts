import { describe, expect, it } from 'vitest';
import { autonomousAllowed } from '../../../supabase/functions/_shared/autonomy-policy';
describe('Persistent background stop', () => {
  for (const kind of ['questions', 'summaries', 'videos', 'diagrams'] as const) {
    it(`keeps ${kind} stopped until both switches are explicitly enabled`, () => {
      const flag = { questions: 'auto_question_generation_enabled', summaries: 'auto_summary_generation_enabled', videos: 'auto_video_generation_enabled', diagrams: 'auto_diagram_generation_enabled' }[kind];
      expect(autonomousAllowed({ ai_enabled: true, autonomous_generation_enabled: false, [flag]: true }, kind)).toBe(false);
      expect(autonomousAllowed({ ai_enabled: true, autonomous_generation_enabled: true, [flag]: false }, kind)).toBe(false);
      expect(autonomousAllowed({ ai_enabled: true, autonomous_generation_enabled: true, [flag]: true }, kind)).toBe(true);
    });
  }
});