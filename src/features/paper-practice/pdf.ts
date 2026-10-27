import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PaperQuestion } from './model';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
/** y/x are in scale-1 PDF units from the top-left; width is the page width. */
export interface PdfLine { text: string; page: number; y: number; height: number; x?: number; width?: number; lineHeight?: number }
export interface Segment { number: string; text: string; page: number; endPage: number; top: number; bottom: number; lines: PdfLine[] }
export interface Part { label: string; text: string; ownText: string; page: number; endPage: number; top: number; bottom: number }

const LETTER = /^\(([a-h])\)\s*/;
const ROMAN = /^\((i{1,3}|iv|vi{0,3}|ix|x)\)\s*/;
const UNIT_AFTER_NUMBER = /^(?:hours?|minutes?|marks?|cm|mm|km|kg|g|m|s|%|°)\b/i;
const atLeft = (l: PdfLine) => l.x === undefined || !l.width || l.x < l.width * 0.2;

/** Split a paper into sequential top-level questions (1, 2, 3 …). A number alone on its line counts. */
export function segmentLines(lines: PdfLine[]): Segment[] {
  const out: Segment[] = []; let active: Segment | undefined;
  for (const line of lines) {
    const match = line.text.match(/^\s*(\d{1,2})(?:[.)])?(?:\s+(.*))?$/);
    const n = match ? Number(match[1]) : 0;
    const rest = match?.[2]?.trim() ?? '';
    const next = n >= 1 && n <= 50 && atLeft(line) && !UNIT_AFTER_NUMBER.test(rest) && (!active ? n === 1 : n === Number(active.number) + 1);
    if (next) {
      if (active) { if (active.endPage === line.page) active.bottom = line.y - 4; out.push(active); }
      active = { number: String(n), text: line.text, page: line.page, endPage: line.page, top: Math.max(0, line.y - 6), bottom: line.height, lines: [line] };
    } else if (active) { active.text += '\n' + line.text; active.endPage = line.page; active.bottom = line.height; active.lines.push(line); }
  }
  if (active) out.push(active);
  return out;
}

/** Split one question into its marked sub-parts: 1(a), 1(b)(i)… Each part keeps the stem as context. */
export function splitParts(seg: Segment): Part[] {
  type Node = { label: string; lines: PdfLine[] };
  const stem: PdfLine[] = []; const nodes: Node[] = [];
  let letter = ''; let letterIntro: PdfLine[] = []; const intros = new Map<string, PdfLine[]>();
  seg.lines.forEach((line, i) => {
    let text = i === 0 ? line.text.replace(/^\s*\d{1,2}[.)]?\s*/, '') : line.text.trim();
    let l = text.match(LETTER); const r0 = text.match(ROMAN);
    // "(i)" is a letter only when no letter part has started yet.
    if (l && l[1] === 'i' && letter) l = null;
    if (l && !(r0 && letter)) {
      letter = l[1]; text = text.slice(l[0].length);
      const r = text.match(ROMAN);
      if (r) { text = text.slice(r[0].length); nodes.push({ label: `(${letter})(${r[1]})`, lines: [{ ...line, text }] }); letterIntro = []; intros.set(letter, []); return; }
      nodes.push({ label: `(${letter})`, lines: [{ ...line, text }] }); letterIntro = nodes[nodes.length - 1].lines; intros.set(letter, letterIntro); return;
    }
    if (r0 && letter) {
      // A roman part turns its parent letter's text into an intro rather than a question.
      const parent = nodes[nodes.length - 1];
      if (parent?.label === `(${letter})`) { nodes.pop(); intros.set(letter, parent.lines); }
      nodes.push({ label: `(${letter})(${r0[1]})`, lines: [{ ...line, text: text.slice(r0[0].length) }] }); return;
    }
    if (nodes.length) nodes[nodes.length - 1].lines.push(line); else stem.push({ ...line, text });
  });
  const join = (ls: PdfLine[]) => ls.map(l => l.text).join('\n').trim();
  if (!nodes.length) return [{ label: seg.number, text: seg.text, ownText: seg.text, page: seg.page, endPage: seg.endPage, top: seg.top, bottom: seg.bottom }];
  return nodes.map((node, i) => {
    const first = node.lines[0]; const last = node.lines[node.lines.length - 1];
    const nextLine = nodes[i + 1]?.lines[0];
    const parentLetter = node.label.match(/^\(([a-h])\)\(/)?.[1];
    const intro = parentLetter ? join(intros.get(parentLetter) ?? []) : '';
    const own = join(node.lines);
    // Include the stem/intro area on the same page so shared figures are not clipped.
    const contextTop = [...stem, ...(parentLetter ? intros.get(parentLetter) ?? [] : [])].filter(l => l.page === first.page).map(l => l.y);
    return {
      label: `${seg.number}${node.label}`,
      text: [join(stem), intro, `${node.label} ${own}`].filter(Boolean).join('\n\n'),
      ownText: own, page: first.page, endPage: last.page,
      top: Math.max(0, Math.min(first.y, ...contextTop) - 6),
      bottom: nextLine && nextLine.page === last.page ? nextLine.y - 4 : (last.page === seg.endPage ? seg.bottom : last.height),
    };
  });
}

/** Map mark-scheme rows ("1(a)(i)", "1 (b)") to their text. */
export function indexMarkScheme(lines: PdfLine[]): Map<string, string> {
  const map = new Map<string, string>(); let key = '';
  for (const line of lines) {
    const m = line.text.match(/^\s*(\d{1,2})\s*(\(\s*[a-h]\s*\))?\s*(\(\s*(?:i{1,3}|iv|vi{0,3}|ix|x)\s*\))?(?=\s|$)/);
    if (m && Number(m[1]) <= 50 && atLeft(line)) {
      key = `${m[1]}${(m[2] ?? '').replace(/\s/g, '')}${(m[3] ?? '').replace(/\s/g, '')}`;
      map.set(key, (map.get(key) ? map.get(key) + '\n' : '') + line.text.slice(m[0].length).trim());
    } else if (key) map.set(key, map.get(key) + '\n' + line.text);
  }
  return map;
}
export function lookupScheme(map: Map<string, string>, label: string): string {
  const exact = map.get(label); if (exact) return exact.trim();
  const letter = label.match(/^\d+\([a-h]\)/)?.[0]; if (letter && map.get(letter)) return map.get(letter)!.trim();
  const n = label.match(/^\d+/)?.[0] ?? '';
  const all = [...map.entries()].filter(([k]) => k === n || k.startsWith(`${n}(`)).map(([k, v]) => `${k} ${v}`).join('\n');
  return all.trim();
}

export async function readPdf(file: Blob, progress: (value: string) => void) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Each PDF must be smaller than 20 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.slice(0, 5)).startsWith('%PDF-')) throw new Error('Choose a valid PDF document.');
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
  if (doc.numPages > 150) { await doc.destroy(); throw new Error('This paper is too long. Upload a PDF with 150 pages or fewer.'); }
  const lines: PdfLine[] = [];
  let ocr: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | undefined;
  // Drop page furniture; bare numbers are only page numbers when they are not in the left margin.
  const keep = (l: PdfLine) => !/^\s*(?:©|UCLES|Cambridge Assessment|\[Turn over|BLANK PAGE|DO NOT WRITE)/i.test(l.text) && !(/^\s*\d+\s*$/.test(l.text) && !atLeft(l));
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      progress(`Reading page ${p} of ${doc.numPages}`);
      const page = await doc.getPage(p); const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent(); const rows = new Map<number, { x: number; text: string; h: number }[]>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round((viewport.height - item.transform[5]) / 3) * 3;
        const row = rows.get(y) ?? []; row.push({ x: item.transform[4], text: item.str, h: Math.abs(item.transform[3]) || 10 }); rows.set(y, row);
      }
      const pageChars = [...rows.values()].flat().reduce((n, i) => n + i.text.trim().length, 0);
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
          const line = { text, page: p, y: Math.round(l.bbox.y0 / scale), x: l.bbox.x0 / scale, width: viewport.width, height: viewport.height, lineHeight: (l.bbox.y1 - l.bbox.y0) / scale };
          if (text && l.confidence > 30 && keep(line)) lines.push(line);
        }
        canvas.width = canvas.height = 0;
        continue;
      }
      for (const [y, row] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
        row.sort((a, b) => a.x - b.x);
        const line = { text: row.map(i => i.text).join(' ').replace(/\s+/g, ' ').trim(), page: p, y: y - Math.max(...row.map(i => i.h)), x: row[0].x, width: viewport.width, height: viewport.height, lineHeight: Math.max(...row.map(i => i.h)) };
        if (keep(line)) lines.push(line);
      }
    }
    if (lines.reduce((n, l) => n + l.text.length, 0) < 80) throw new Error('We could not read any text in this PDF, even with scanning. Try a clearer, upright scan.');
    return { doc, segments: segmentLines(lines), lines };
  } catch (e) { await doc.destroy(); throw e; } finally { await ocr?.terminate(); }
}

const FIGURE = /\b(?:fig(?:ure)?\.?\s*\d|table\s*\d|diagram|graph|grid|shown (?:below|above|opposite)|the (?:table|chart))\b/i;
const SCALE = 2;

/** Crop [top, bottom] of a page (scale-1 units) at high resolution, trimming blank margins but never labels. */
async function cropPage(doc: pdfjs.PDFDocumentProxy, pageNo: number, top: number, bottom: number): Promise<string | undefined> {
  const page = await doc.getPage(pageNo); const viewport = page.getViewport({ scale: SCALE });
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d'); if (!ctx) return undefined;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  let y0 = Math.max(0, Math.floor(top * SCALE)); let y1 = Math.min(canvas.height, Math.ceil(bottom * SCALE));
  if (y1 - y0 < 40) { y0 = 0; y1 = canvas.height; }
  // Trim blank rows/columns (answer space) inside the region, keeping a padding so labels stay intact.
  const img = ctx.getImageData(0, y0, canvas.width, y1 - y0).data; const w = canvas.width; const h = y1 - y0;
  let minX = w, maxX = 0, minY = h, maxY = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const i = (y * w + x) * 4; if (img[i] < 200 || img[i + 1] < 200 || img[i + 2] < 200) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const pad = 12 * SCALE / 2;
  if (maxX <= minX) { minX = 0; maxX = w; minY = 0; maxY = h; }
  const sx = Math.max(0, minX - pad), sy = y0 + Math.max(0, minY - pad);
  const sw = Math.min(w, maxX + pad) - sx, sh = Math.min(y1, y0 + maxY + pad) - sy;
  const crop = document.createElement('canvas'); crop.width = sw; crop.height = sh;
  crop.getContext('2d')?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const url = crop.toDataURL('image/png'); canvas.width = canvas.height = 0; return url;
}

export async function extractPair(question: Blob, scheme: Blob, progress: (value: string) => void): Promise<PaperQuestion[]> {
  const qp = await readPdf(question, progress);
  try {
    const ms = await readPdf(scheme, progress);
    try {
      if (!qp.segments.length) throw new Error('Question numbers could not be identified. Upload a paper beginning with question 1.');
      const scheme = indexMarkScheme(ms.lines);
      const questions: PaperQuestion[] = [];
      for (const s of qp.segments) {
        progress(`Extracting question ${s.number}`);
        const parts = splitParts(s);
        // A figure in the stem belongs to every part of that question.
        const stemFigure = FIGURE.test(s.lines[0]?.text ?? '') || FIGURE.test(parts[0] ? parts[0].text.slice(0, parts[0].text.length - parts[0].ownText.length) : '');
        for (const part of parts) {
          const figure = stemFigure || FIGURE.test(part.ownText);
          let image: string | undefined;
          if (figure) {
            // Same-page parts crop tightly; parts spanning pages keep the first page from the part's top.
            const pageEnd = (n: number) => qp.lines.find(l => l.page === n)?.height ?? 842;
            if (stemFigure && !FIGURE.test(part.ownText)) {
              // Figure printed in the shared stem: crop the stem area, which never bleeds into the next question.
              const firstPart = parts[0];
              image = await cropPage(qp.doc, s.page, s.top, firstPart.page === s.page && parts.length > 1 ? firstPart.top + 30 : (s.page === s.endPage ? s.bottom : pageEnd(s.page)));
            } else image = await cropPage(qp.doc, part.page, part.top, part.page === part.endPage ? part.bottom : pageEnd(part.page));
          }
          const markValues = [...part.ownText.matchAll(/\[(\d{1,3})\]/g)].map(m => Number(m[1]));
          questions.push({ id: crypto.randomUUID(), number: part.label, text: part.text, page: part.page,
            marks: markValues.reduce((a, b) => a + b, 0), topic: '', subtopic: '', contentPoint: '', markScheme: lookupScheme(scheme, part.label),
            modelAnswer: '', image, figure, classified: false });
        }
      }
      return questions;
    } finally { await ms.doc.destroy(); }
  } finally { await qp.doc.destroy(); }
}
