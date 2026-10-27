import { afterEach, expect, it, vi } from 'vitest';
import { figureSource, sanitizePaperFigures, verifyFigure } from './figureValidation';
import type { Paper } from './model';

afterEach(() => vi.unstubAllGlobals());
it('rejects missing, null-equivalent, and invalid image addresses', async () => {
  expect(await verifyFigure(undefined)).toBe(false);
  expect(await verifyFigure('')).toBe(false);
  expect(await verifyFigure('javascript:alert(1)')).toBe(false);
  expect(await verifyFigure('not-an-image')).toBe(false);
});
it('discards a broken database diagram reference without changing question text', async () => {
  class BrokenImage {
    onerror?: () => void;
    set src(_value: string) { queueMicrotask(() => this.onerror?.()); }
  }
  vi.stubGlobal('Image', BrokenImage);
  const paper: Paper = { id: 'paper', ownerId: 'owner', title: 'Paper', subject: 'biology', createdAt: '', isShared: false, synced: false,
    questions: [{ id: 'q', number: '4', text: '4 Horses are mammals.', page: 1, marks: 1, topic: '', subtopic: '', contentPoint: '', markScheme: '', modelAnswer: '', figure: true, classified: false, diagram_image_path: 'https://example.test/broken.png' }] };
  const safe = await sanitizePaperFigures(paper);
  expect(figureSource(safe.questions[0])).toBeUndefined();
  expect(safe.questions[0].text).toBe('4 Horses are mammals.');
  expect(paper.questions[0].diagram_image_path).toBe('https://example.test/broken.png');
});