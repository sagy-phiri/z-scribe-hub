import { expect, it } from 'vitest';
import { figureInkBounds, isTextOnly } from './figureBounds';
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
function fixture(width = 500, height = 240) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const ink = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const p = (j * width + i) * 4; data[p] = data[p + 1] = data[p + 2] = 0; } };
  return { data, width, height, ink };
}
it('rejects multiple closely spaced paragraph lines even when their combined band exceeds 36px', () => {
  const f = fixture();
  for (let y = 20; y < 180; y += 22) for (let x = 15; x < 460; x += 12) f.ink(x, y, 7, 14);
  expect(isTextOnly(f.data, f.width, f.height)).toBe(true);
  expect(figureInkBounds(f.data, f.width, f.height)).toBeUndefined();
});
it('rejects a question header and answer-space rules instead of treating them as diagrams', () => {
  const f = fixture();
  for (let x = 15; x < 420; x += 12) f.ink(x, 20, 7, 14);
  f.ink(15, 60, 430, 2); f.ink(15, 95, 430, 2);
  expect(isTextOnly(f.data, f.width, f.height)).toBe(true);
});
it('keeps a sparse connected graph with labels', () => {
  const f = fixture(); f.ink(60, 40, 2, 150); f.ink(60, 188, 270, 2);
  for (let i = 0; i < 100; i++) f.ink(60 + i * 2, 185 - i, 3, 3);
  f.ink(45, 30, 8, 12);
  expect(isTextOnly(f.data, f.width, f.height)).toBe(false);
  expect(figureInkBounds(f.data, f.width, f.height)).toBeDefined();
});
it('keeps a grid table but rejects watermark-like disconnected lettering', () => {
  const f = fixture();
  for (const x of [60, 160, 260]) f.ink(x, 40, 2, 120);
  for (const y of [40, 100, 158]) f.ink(60, y, 202, 2);
  expect(isTextOnly(f.data, f.width, f.height)).toBe(false);
  const text = fixture();
  for (let i = 0; i < 25; i++) text.ink(20 + i * 12, 20 + i * 5, 7, 14);
  expect(isTextOnly(text.data, text.width, text.height)).toBe(true);
});