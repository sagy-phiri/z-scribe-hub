export interface InkBox { x: number; y: number; width: number; height: number }
/** Connected ink, not the combined height of several lines of disconnected letters. */
export function visualInkBounds(data: Uint8ClampedArray, width: number, height: number): InkBox | undefined {
  if (width < 1 || height < 1 || data.length !== width * height * 4) return undefined;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const visuals: InkBox[] = [];
  const dark = (p: number) => data[p * 4 + 3] > 0 && Math.min(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) < 190;
  for (let p = 0; p < seen.length; p++) {
    if (seen[p] || !dark(p)) continue;
    seen[p] = 1; stack.push(p);
    let left = width, right = 0, top = height, bottom = 0, pixels = 0;
    while (stack.length) {
      const at = stack.pop(); if (at === undefined) break;
      const x = at % width, y = Math.floor(at / width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); pixels++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny * width + nx;
        if (!seen[next] && dark(next)) { seen[next] = 1; stack.push(next); }
      }
    }
    // Letters, dots, rules/answer lines and single text strips are not visual evidence.
    if (right - left >= 36 && bottom - top >= 36 && pixels >= 80) visuals.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 });
  }
  if (!visuals.length) return undefined;
  const x = Math.min(...visuals.map(v => v.x)), y = Math.min(...visuals.map(v => v.y));
  return { x, y, width: Math.max(...visuals.map(v => v.x + v.width)) - x, height: Math.max(...visuals.map(v => v.y + v.height)) - y };
}

export const isTextOnly = (data: Uint8ClampedArray, width: number, height: number) => !visualInkBounds(data, width, height);
/** Pick a substantial diagram band, keeping nearby labels; isolated prose is not a figure. */
export function figureInkBounds(data: Uint8ClampedArray, width: number, height: number): InkBox | undefined {
  const visual = visualInkBounds(data, width, height);
  if (!visual) return undefined;
  const bands: { top: number; bottom: number; left: number; right: number }[] = [];
  let band: typeof bands[number] | undefined;
  for (let y = 0; y < height; y++) {
    let left = width, right = -1;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] > 0 && Math.min(data[i], data[i + 1], data[i + 2]) < 190) { left = Math.min(left, x); right = x; }
    }
    if (right < 0) continue;
    if (!band || y - band.bottom > 24) { band = { top: y, bottom: y, left, right }; bands.push(band); }
    else { band.bottom = y; band.left = Math.min(band.left, left); band.right = Math.max(band.right, right); }
  }
  const substantial = bands.filter(b => b.bottom >= visual.y && b.top < visual.y + visual.height);
  if (!substantial.length) return undefined;
  const top = Math.max(0, Math.min(...substantial.map(b => b.top)) - 16);
  const bottom = Math.min(height, Math.max(...substantial.map(b => b.bottom)) + 17);
  const neighbours = bands.filter(b => b.bottom >= top - 24 && b.top <= bottom + 24);
  const x = Math.max(0, Math.min(...neighbours.map(b => b.left)) - 16);
  const y = Math.max(0, Math.min(...neighbours.map(b => b.top)) - 16);
  return { x, y, width: Math.min(width, Math.max(...neighbours.map(b => b.right)) + 17) - x, height: Math.min(height, Math.max(...neighbours.map(b => b.bottom)) + 17) - y };
}