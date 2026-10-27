import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PaperQuestion } from './model';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export interface PdfLine { text: string; page: number; y: number; height: number }
export interface Segment { number: string; text: string; page: number; endPage: number; top: number; bottom: number }
export function segmentLines(lines: PdfLine[]): Segment[] {
  const out: Segment[] = []; let active: Segment | undefined;
  for (const line of lines) {
    // Require sequential top-level question numbers; do not split (a)/(i) parts or numbered data.
    const match = line.text.match(/^\s*(\d{1,2})(?:[.)]|\s{1,})(?=\s*\D)(.*)/);
    const n = match ? Number(match[1]) : 0;
    const next = n >= 1 && n <= 50 && (!active ? n === 1 : n === Number(active.number) + 1);
    if (next) {
      if (active) { if (active.endPage === line.page) active.bottom = line.y - 8; out.push(active); }
      active = { number: String(n), text: line.text, page: line.page, endPage: line.page, top: Math.max(0, line.y - 12), bottom: line.height };
    } else if (active) { active.text += '\n' + line.text; active.endPage = line.page; active.bottom = line.height; }
  }
  if (active) out.push(active);
  return out;
}
export async function readPdf(file: Blob, progress: (value: string) => void) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Each PDF must be smaller than 20 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.slice(0, 5)).startsWith('%PDF-')) throw new Error('Choose a valid PDF document.');
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
  if (doc.numPages > 150) { await doc.destroy(); throw new Error('This paper is too long. Upload a PDF with 150 pages or fewer.'); }
  const lines: PdfLine[] = [];
  // Lazily created OCR worker, only for image-only pages.
  let ocr: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | undefined;
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      progress(`Reading page ${p} of ${doc.numPages}`);
      const page = await doc.getPage(p); const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent(); const rows = new Map<number, { x: number; text: string }[]>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round((viewport.height - item.transform[5]) / 3) * 3;
        const row = rows.get(y) ?? []; row.push({ x: item.transform[4], text: item.str }); rows.set(y, row);
      }
      const pageChars = [...rows.values()].flat().reduce((n, i) => n + i.text.trim().length, 0);
      const keep = (text: string) => !/^\s*(?:©|UCLES|Cambridge Assessment|\[Turn over|\d+\s*$)/i.test(text);
      if (pageChars < 20) {
        progress(`Scanning page ${p} of ${doc.numPages} (OCR)`);
        if (!ocr) { const { createWorker } = await import('tesseract.js'); ocr = await createWorker('eng'); }
        const scale = 2; const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas'); canvas.width = vp.width; canvas.height = vp.height;
        const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('This browser cannot scan PDF pages.');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const { data } = await ocr.recognize(canvas);
        for (const l of data.lines ?? []) {
          const text = l.text.replace(/\s+/g, ' ').trim();
          if (text && l.confidence > 30 && keep(text)) lines.push({ text, page: p, y: Math.round(l.bbox.y0 / scale), height: viewport.height });
        }
        canvas.width = canvas.height = 0;
        continue;
      }
      for (const [y, row] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
        const text = row.sort((a, b) => a.x - b.x).map(i => i.text).join(' ');
        if (keep(text)) lines.push({ text, page: p, y, height: viewport.height });
      }
    }
    if (lines.reduce((n, l) => n + l.text.length, 0) < 80) throw new Error('We could not read any text in this PDF, even with scanning. Try a clearer, upright scan.');
    return { doc, segments: segmentLines(lines), lines };
  } catch (e) { await doc.destroy(); throw e; } finally { await ocr?.terminate(); }
}
export async function extractPair(question: Blob, scheme: Blob, progress: (value: string) => void): Promise<PaperQuestion[]> {
  const qp = await readPdf(question, progress);
  try {
    const ms = await readPdf(scheme, progress);
    try {
      if (!qp.segments.length) throw new Error('Question numbers could not be identified. Upload a paper beginning with question 1.');
      const questions: PaperQuestion[] = [];
      for (const s of qp.segments) {
        progress(`Extracting question ${s.number}`);
        const figure = /\b(?:fig(?:ure)?\.?\s*\d|table\s*\d|diagram|graph shown|shown below)\b/i.test(s.text);
        const page = await qp.doc.getPage(s.page); const viewport = page.getViewport({ scale: 1.3 });
        const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d'); let image: string | undefined;
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport }).promise;
          // Keep the original diagram/table AND labels. Multi-page/ambiguous bounds use full-page evidence.
          if (figure && s.page === s.endPage) {
            const crop = document.createElement('canvas'); crop.width = canvas.width;
            const top = Math.floor(s.top * 1.3); crop.height = Math.max(1, Math.min(canvas.height - top, Math.ceil((s.bottom - s.top) * 1.3)));
            const cc = crop.getContext('2d'); if (cc) { cc.drawImage(canvas, 0, top, canvas.width, crop.height, 0, 0, canvas.width, crop.height); image = crop.toDataURL('image/png'); }
          }
          if (!image) image = canvas.toDataURL('image/png');
        }
        const markScheme = ms.segments.find(m => m.number === s.number)?.text ?? '';
        const markValues = [...s.text.matchAll(/\[(\d{1,3})\]/g)].map(m => Number(m[1]));
        questions.push({ id: crypto.randomUUID(), number: s.number, text: s.text, page: s.page,
          marks: markValues.reduce((a, b) => a + b, 0), topic: '', subtopic: '', contentPoint: '', markScheme,
          modelAnswer: '', image, figure, classified: false });
      }
      return questions;
    } finally { await ms.doc.destroy(); }
  } finally { await qp.doc.destroy(); }
}
