export interface InkBox { x: number; y: number; width: number; height: number }
/** Pick a substantial diagram band, keeping nearby labels; isolated prose is not a figure. */
export function figureInkBounds(data: Uint8ClampedArray, width: number, height: number): InkBox | undefined {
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
  const substantial = bands.filter(b => b.bottom - b.top >= 36 && b.right - b.left >= 36);
  if (!substantial.length) return undefined;
  const top = Math.max(0, Math.min(...substantial.map(b => b.top)) - 16);
  const bottom = Math.min(height, Math.max(...substantial.map(b => b.bottom)) + 17);
  const neighbours = bands.filter(b => b.bottom >= top - 24 && b.top <= bottom + 24);
  const x = Math.max(0, Math.min(...neighbours.map(b => b.left)) - 16);
  const y = Math.max(0, Math.min(...neighbours.map(b => b.top)) - 16);
  return { x, y, width: Math.min(width, Math.max(...neighbours.map(b => b.right)) + 17) - x, height: Math.min(height, Math.max(...neighbours.map(b => b.bottom)) + 17) - y };
}