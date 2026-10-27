import { isTextOnly } from './figureBounds';
import type { Paper, PaperQuestion } from './model';

const checks = new Map<string, Promise<boolean>>();
/** Fail closed for broken/opaque URLs. Legacy crops must pass the same ink test as new crops. */
export function verifyFigure(src: string | undefined): Promise<boolean> {
  if (!src?.trim() || !/^(?:data:image\/(?:png|jpeg|webp);base64,|blob:|https?:\/\/)/i.test(src)) return Promise.resolve(false);
  const previous = checks.get(src); if (previous) return previous;
  const result = new Promise<boolean>(resolve => {
    const image = new Image(); image.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => finish(false), 10000);
    const finish = (valid: boolean) => { clearTimeout(timeout); image.onload = image.onerror = null; resolve(valid); };
    image.onerror = () => finish(false);
    image.onload = () => {
      try {
        if (!image.naturalWidth || !image.naturalHeight) { finish(false); return; }
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas'); canvas.width = Math.ceil(image.naturalWidth * scale); canvas.height = Math.ceil(image.naturalHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true }); if (!ctx) { finish(false); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        finish(!isTextOnly(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height));
        canvas.width = canvas.height = 0;
      } catch { finish(false); }
    };
    image.src = src;
  });
  if (checks.size >= 100) checks.delete(checks.keys().next().value ?? '');
  checks.set(src, result); return result;
}

export function figureSource(q: PaperQuestion): string | undefined {
  return q.image || q.diagramUrl || q.diagram_image_path || undefined;
}

export async function sanitizePaperFigures(paper: Paper): Promise<Paper> {
  const questions: PaperQuestion[] = [];
  for (const q of paper.questions) {
    const src = figureSource(q);
    if (!src) { questions.push(q); continue; }
    questions.push(await verifyFigure(src) ? { ...q, image: src } : { ...q, image: undefined, diagramUrl: undefined, diagram_image_path: undefined });
  }
  return { ...paper, questions };
}