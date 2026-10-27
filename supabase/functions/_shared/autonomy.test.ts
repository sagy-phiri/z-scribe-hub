import { describe, expect, it } from 'vitest';
import { autonomousAllowed } from './autonomy';
describe('Explicit autonomous controls', () => {
  for (const kind of ['questions', 'summaries', 'videos', 'diagrams'] as const) {
    it(`keeps ${kind} off when the master switch is off despite enabled individual engines`, () => {
      expect(autonomousAllowed({ ai_enabled: true, autonomous_generation_enabled: false, auto_question_generation_enabled: true, auto_summary_generation_enabled: true, auto_video_generation_enabled: true, auto_diagram_generation_enabled: true }, kind)).toBe(false);
    });
    it(`requires an explicit individual ${kind} enable`, () => {
      const settings = { ai_enabled: true, autonomous_generation_enabled: true, [`auto_${kind === 'diagrams' ? 'diagram' : kind === 'videos' ? 'video' : kind === 'summaries' ? 'summary' : 'question'}_generation_enabled`]: true };
      expect(autonomousAllowed(settings, kind)).toBe(true);
      expect(autonomousAllowed({ ai_enabled: true, autonomous_generation_enabled: true }, kind)).toBe(false);
    });
  }
});