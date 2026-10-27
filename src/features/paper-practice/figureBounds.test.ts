import { expect, it } from 'vitest';
import { figureInkBounds } from './figureBounds';
it('crops a diagram with adjacent labels but not isolated neighbouring prose', () => {
  const width = 300, height = 300; const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const ink = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const p = (j * width + i) * 4; data[p] = data[p + 1] = data[p + 2] = 0; } };
  ink(30, 5, 230, 8); ink(90, 100, 100, 80); ink(65, 105, 15, 10); ink(130, 190, 30, 8); ink(30, 260, 230, 8);
  const bounds = figureInkBounds(data, width, height);
  expect(bounds).toEqual({ x: 49, y: 84, width: 157, height: 130 });
});
it('does not substitute a full-page crop when no diagram ink exists', () => {
  expect(figureInkBounds(new Uint8ClampedArray(100 * 100 * 4).fill(255), 100, 100)).toBeUndefined();
});