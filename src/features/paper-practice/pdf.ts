import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PaperQuestion } from './model';
import { cleanQuestionText } from './presentation';
import { figureInkBounds, isTextOnly } from './figureBounds';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
/** y/x are in scale-1 PDF units from the top-left; width is the page width. */
export interface PdfLine { text: string; page: number; y: number; height: number; x?: number; width?: number; lineHeight?: number; cells?: { x: number; text: string; width: number }[] }
export interface Segment { number: string; text: string; page: number; endPage: number; top: number; bottom: number; lines: PdfLine[] }
export interface Part { label: string; text: string; ownText: string; page: number; endPage: number; top: number; bottom: number; lines?: PdfLine[] }

const LETTER = /^\(?([a-h])\)\s*/;
const ROMAN = /^\(?(i{1,3}|iv|vi{0,3}|ix|x)\)\s*/;
const CAP = /^\(([A-D])\)\s*/;
const UNIT_AFTER_NUMBER = /^(?:hours?|minutes?|marks?|cm|mm|km|kg|g|m|s|%|°)\b/i;
const MONTH = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
const atLeft = (l: PdfLine) => l.x === undefined || !l.width || l.x < l.width * 0.2;

/** Split a paper into top-level questions. Numbers must increase (gaps allowed); dates, units, sums and data rows are ignored. */
export function segmentLines(lines: PdfLine[]): Segment[] {
  const out: Segment[] = []; let active: Segment | undefined;
  for (const line of lines) {
    const match = line.text.match(/^\s*(\d{1,2})(?:[.)])?(?:\s*(?=\()|\s+|$)(.*)$/);
    const n = match ? Number(match[1]) : 0;
    const rest = match?.[2]?.trim() ?? '';
    const candidate = n >= 1 && n <= 50 && atLeft(line) && !UNIT_AFTER_NUMBER.test(rest) && !MONTH.test(rest) && !/^[\d.,:/=+\-×÷<>*]/.test(rest);
    const prev = active ? Number(active.number) : 0;
    const next = candidate && (!active ? n <= 3 : n > prev && n <= prev + 4);
    if (next) {
      if (active) { if (active.endPage === line.page) active.bottom = line.y - 4; out.push(active); }
      active = { number: String(n), text: line.text, page: line.page, endPage: line.page, top: Math.max(0, line.y - 6), bottom: line.height, lines: [line] };
    } else if (active) { active.text += '\n' + line.text; active.endPage = line.page; active.bottom = line.height; active.lines.push(line); }
  }
  if (active) out.push(active);
  return out;
}

/** Split one question into marked sub-parts: 1(a), 1(b)(i), 1(b)(ii)(A), a), i)… Each part keeps its stem/intros as context. */
export function splitParts(seg: Segment): Part[] {
  type Node = { label: string; lines: PdfLine[] };
  const stem: PdfLine[] = []; const nodes: Node[] = []; const intros = new Map<string, PdfLine[]>();
  let letter = ''; let roman = '';
  const open = (label: string, line: PdfLine, text: string) => { nodes.push({ label, lines: [{ ...line, text }] }); };
  // A deeper part turns its parent's text into an intro rather than a question.
  const demote = (label: string) => { const last = nodes[nodes.length - 1]; if (last?.label === label) { nodes.pop(); intros.set(label, last.lines); } };
  seg.lines.forEach((line, i) => {
    let text = i === 0 ? line.text.replace(/^\s*\d{1,2}[.)]?\s*/, '') : line.text.trim();
    const l = text.match(LETTER);
    if (l) {
      letter = l[1]; roman = ''; text = text.slice(l[0].length);
      const r = text.match(ROMAN);
      if (r) { roman = `(${letter})(${r[1]})`; intros.set(`(${letter})`, []); open(roman, line, text.slice(r[0].length)); return; }
      open(`(${letter})`, line, text); return;
    }
    const r = text.match(ROMAN);
    if (r) {
      if (letter) demote(`(${letter})`);
      roman = `${letter ? `(${letter})` : ''}(${r[1]})`; text = text.slice(r[0].length);
      const c = text.match(CAP);
      if (c) { intros.set(roman, []); open(`${roman}(${c[1]})`, line, text.slice(c[0].length)); return; }
      open(roman, line, text); return;
    }
    const c = text.match(CAP);
    if (c && roman) { demote(roman); open(`${roman}(${c[1]})`, line, text.slice(c[0].length)); return; }
    if (nodes.length) nodes[nodes.length - 1].lines.push(line); else stem.push({ ...line, text });
  });
  const join = (ls: PdfLine[]) => linesToMarkdown(ls);
  if (!nodes.length) return [{ label: seg.number, text: seg.text, ownText: seg.text, page: seg.page, endPage: seg.endPage, top: seg.top, bottom: seg.bottom, lines: seg.lines }];
  return nodes.map((node, i) => {
    const first = node.lines[0]; const last = node.lines[node.lines.length - 1];
    const nextLine = nodes[i + 1]?.lines[0];
    const groups = node.label.match(/\([^)]+\)/g) ?? [];
    const ancestors = groups.slice(0, -1).map((_, k) => groups.slice(0, k + 1).join(''));
    const introLines = ancestors.flatMap(a => intros.get(a) ?? []);
    const own = join(node.lines);
    const contextTop = [...stem, ...introLines].filter(l => l.page === first.page).map(l => l.y);
    return {
      label: `${seg.number}${node.label}`,
      text: [join(stem), ...ancestors.map(a => join(intros.get(a) ?? [])), `${node.label} ${own}`].filter(Boolean).join('\n\n'),
      ownText: own, page: first.page, endPage: last.page, lines: node.lines,
      top: Math.max(0, Math.min(first.y, ...contextTop) - 6),
      bottom: nextLine && nextLine.page === last.page ? nextLine.y - 4 : (last.page === seg.endPage ? seg.bottom : last.height),
    };
  });
}

const STOP_TABLE = /^\s*\(?[a-hivx]+\)|^(?:Describe|Explain|Predict|Complete|State|Calculate|The investigation|A student)\b/i;
function tableMarkdown(rows: PdfLine[]): string[] | undefined {
  const multi = rows.filter(r => (r.cells?.length ?? 0) > 1);
  if (multi.length < 1) return undefined;
  const reference = [...multi].sort((a, b) => (b.cells?.length ?? 0) - (a.cells?.length ?? 0) || b.y - a.y)[0];
  const anchors = (reference.cells ?? []).map(c => c.x).sort((a, b) => a - b);
  if (anchors.length < 2 || anchors.length > 12) return undefined;
  const cells = rows.map(r => { const values = anchors.map(() => ''); for (const cell of r.cells ?? []) { const at = anchors.reduce((best, x, k) => Math.abs(x - cell.x) < Math.abs(anchors[best] - cell.x) ? k : best, 0); values[at] = [values[at], cell.text].filter(Boolean).join(' '); } return values; });
  let headerCount = 1;
  while (headerCount < cells.length && headerCount < 4 && !/^(?:[A-D]|glycogen|cellulose|protein|fat|-?\d+)$/i.test(cells[headerCount][0].trim()) && !cells[headerCount].some(c => /^-?\d+(?:\.\d+)?(?:\s*:\s*\d+)?$/.test(c.trim()))) headerCount++;
  const headers = anchors.map((_, c) => cells.slice(0, headerCount).map(row => row[c]).filter(Boolean).join(' '));
  const escape = (s: string) => s.replace(/\|/g, '\\|');
  return [`| ${headers.map(escape).join(' | ')} |`, `| ${anchors.map(() => '---').join(' | ')} |`, ...cells.slice(headerCount).map(row => `| ${row.map(escape).join(' | ')} |`)];
}
const gridRow = (l: PdfLine) => (l.cells?.length ?? 0) >= 2 && (l.cells ?? []).every(c => c.text.trim().length <= 30) && !STOP_TABLE.test(l.text);

/** Reconstruct tables using PDF column positions: captioned tables and uncaptioned aligned grids (frequency, x/y, data tables). */
export function linesToMarkdown(lines: PdfLine[]): string {
  const result: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^Table\s+\d+(?:\.\d+)?$/i.test(line.text.trim())) {
      result.push(line.text);
      const rows: PdfLine[] = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (STOP_TABLE.test(lines[j].text) || lines[j].page !== line.page || !lines[j].cells?.length) break;
        rows.push(lines[j]);
      }
      const md = tableMarkdown(rows); if (md) { result.push(...md); i += rows.length; }
      continue;
    }
    if (gridRow(line)) {
      const rows: PdfLine[] = [line];
      for (let j = i + 1; j < lines.length && lines[j].page === line.page && gridRow(lines[j]); j++) rows.push(lines[j]);
      const counts = rows.map(r => r.cells!.length); const max = Math.max(...counts);
      const numeric = rows.filter(r => r.cells!.some(c => /^-?\d+(?:[.,]\d+)?%?$/.test(c.text.trim()))).length;
      // Require an aligned grid: ≥3 rows, ≥2 sharing the widest column count, and mostly data rows.
      if (rows.length >= 3 && counts.filter(c => c === max).length >= 2 && numeric * 2 >= rows.length) {
        const md = tableMarkdown(rows); if (md) { result.push(...md); i += rows.length - 1; continue; }
      }
    }
    result.push(line.text);
  }
  return result.join('\n');
}

type MarkSchemeLabelState = { num: string; letter: string };
function readMarkSchemeLabel(text: string, state: MarkSchemeLabelState) {
  const m = text.match(/^\s*(\d{1,2})\s*(?:\(\s*([a-h])\s*\)|([a-h])(?=[\s(]|$))?\s*(?:\(\s*(i{1,3}|iv|vi{0,3}|ix|x)\s*\)|(i{1,3}|iv|vi{0,3}|ix|x)(?=\s|$))?\s*(?:\(\s*([A-D])\s*\))?(?=\s|$)/);
  if (m && Number(m[1]) <= 50) {
    state.num = m[1];
    const letter = m[2] ?? m[3];
    const roman = m[4] ?? m[5];
    if (letter) state.letter = letter;
    else if (!roman) state.letter = '';
    return {
      key: `${state.num}${letter ? `(${letter})` : roman && state.letter ? `(${state.letter})` : ''}${roman ? `(${roman})` : ''}${m[6] ? `(${m[6]})` : ''}`,
      length: m[0].length,
    };
  }
  if (state.num) {
    const continuation = text.match(/^\s*\(\s*([a-h]|i{1,3}|iv|vi{0,3}|ix|x)\s*\)(?=\s|$)/);
    if (continuation) {
      const value = continuation[1];
      if (/^[a-h]$/.test(value)) {
        state.letter = value;
        return { key: `${state.num}(${value})`, length: continuation[0].length };
      }
      return { key: `${state.num}${state.letter ? `(${state.letter})` : ''}(${value})`, length: continuation[0].length };
    }
  }
  return undefined;
}

function isMarkSchemeFurniture(text: string) {
  const line = text.trim();
  return /^(?:PUBLISHED|Question\s+Answer\s+Marks(?:\s+Guidance)?)$/i.test(line)
    || /^\d{4}\s*\/\s*\d{2}\b.*(?:Cambridge IGCSE|Mark Scheme)/i.test(line)
    || /^©\s*(?:UCLES|Cambridge)/i.test(line);
}

function markSchemeQuestionColumnEnds(lines: PdfLine[]): Map<number, number> {
  const ends = new Map<number, number>();
  const label = /^\s*\d{1,2}\s*(?:\(\s*[a-h]\s*\)|[a-h](?=[\s(]|$)|\(\s*(?:i{1,3}|iv|vi{0,3}|ix|x)\s*\))/i;
  for (const line of lines) {
    const cells = line.cells ?? [];
    const questionHeader = cells.find(cell => /^question$/i.test(cell.text.trim()));
    const labelledQuestion = cells[0] && label.test(cells[0].text) ? cells[0] : undefined;
    const x = labelledQuestion?.x ?? questionHeader?.x;
    if (x === undefined) continue;
    ends.set(line.page, Math.max(ends.get(line.page) ?? 0, x + 30));
  }
  return ends;
}

function readMarkSchemeLineLabel(line: PdfLine, state: MarkSchemeLabelState, questionColumnEnds: Map<number, number>) {
  const firstCell = line.cells?.[0];
  if (firstCell && questionColumnEnds.has(line.page)) {
    const columnEnd = questionColumnEnds.get(line.page);
    if (columnEnd === undefined || firstCell.x >= columnEnd) return undefined;
    return readMarkSchemeLabel(firstCell.text, state);
  }
  return atLeft(line) ? readMarkSchemeLabel(line.text, state) : undefined;
}

/** Read the explicit marks-column total for each labelled mark-scheme row. */
export function indexMarkSchemeMarks(lines: PdfLine[]): Map<string, number> {
  const columns = new Map<number, { start: number; end: number }>();
  for (const line of lines) {
    const markColumn = line.cells?.find(cell => /^marks$/i.test(cell.text.trim()));
    if (!markColumn) continue;
    const nextColumn = line.cells?.filter(cell => cell.x > markColumn.x).sort((a, b) => a.x - b.x)[0];
    columns.set(line.page, { start: markColumn.x - 12, end: nextColumn?.x ?? Number.POSITIVE_INFINITY });
  }

  const marks = new Map<string, number>();
  const state: MarkSchemeLabelState = { num: '', letter: '' };
  const questionColumnEnds = markSchemeQuestionColumnEnds(lines);
  for (const line of lines) {
    if (isMarkSchemeFurniture(line.text)) continue;
    const parsed = readMarkSchemeLineLabel(line, state, questionColumnEnds);
    const column = columns.get(line.page);
    if (!parsed || !column) continue;
    const value = line.cells?.find(cell => cell.x >= column.start && cell.x < column.end)?.text.trim();
    const total = value?.match(/^(\d{1,3})(?=\s|$)/);
    if (total && Number(total[1]) > 0) marks.set(parsed.key, Number(total[1]));
  }
  return marks;
}

/** Map mark-scheme rows ("1(a)(i)", "1 b ii", continuation "(ii)" rows) to their text. */
export function indexMarkScheme(lines: PdfLine[]): Map<string, string> {
  const map = new Map<string, string>(); let key = '';
  const state: MarkSchemeLabelState = { num: '', letter: '' };
  const questionColumnEnds = markSchemeQuestionColumnEnds(lines);
  const add = (k: string, text: string) => { key = k; map.set(k, (map.get(k) ? map.get(k) + '\n' : '') + text.trim()); };
  for (const line of lines) {
    if (isMarkSchemeFurniture(line.text)) continue;
    const parsed = readMarkSchemeLineLabel(line, state, questionColumnEnds);
    if (parsed) {
      const cells = line.cells;
      const separateQuestionCell = !!cells?.[0] && cells[0].x < (questionColumnEnds.get(line.page) ?? 0) && cells.length > 1;
      add(parsed.key, separateQuestionCell ? cells.slice(1).map(cell => cell.text).join(' ') : line.text.slice(parsed.length));
    }
    else if (key) map.set(key, map.get(key) + '\n' + line.text);
  }
  return map;
}
/** Exact row, else its own sub-rows, else the nearest ancestor row only when that ancestor has no separately marked sub-rows. */
export function lookupScheme(map: Map<string, string>, label: string): string {
  const exact = map.get(label)?.trim(); if (exact) return exact;
  const keys = [...map.keys()];
  const children = keys.filter(k => k.startsWith(`${label}(`)).map(k => `${k} ${map.get(k)}`).join('\n').trim();
  if (children) return children;
  const groups = label.match(/\([^)]+\)/g) ?? []; const n = label.match(/^\d+/)?.[0] ?? '';
  for (let k = groups.length - 1; k >= 0; k--) {
    const prefix = n + groups.slice(0, k).join('');
    const value = map.get(prefix)?.trim();
    if (value && !keys.some(key => key.startsWith(`${prefix}(`))) return value;
  }
  return '';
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
  const keep = (l: PdfLine) => !!cleanQuestionText(l.text) && !/^\s*(?:©|UCLES|Cambridge Assessment|\[Turn over|BLANK PAGE|DO NOT WRITE)/i.test(l.text) && !(/^\s*\d+\s*$/.test(l.text) && !atLeft(l));
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      progress(`Reading page ${p} of ${doc.numPages}`);
      const page = await doc.getPage(p); const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent(); const rows = new Map<number, { x: number; text: string; h: number; width: number }[]>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        // Rotated margin notices must not be merged into question/table rows.
        if (Math.abs(item.transform[1]) > Math.abs(item.transform[0])) continue;
        const y = Math.round((viewport.height - item.transform[5]) / 3) * 3;
        const row = rows.get(y) ?? []; row.push({ x: item.transform[4], text: item.str, h: Math.abs(item.transform[3]) || 10, width: item.width }); rows.set(y, row);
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
          const line = { text, page: p, y: Math.round(l.bbox.y0 / scale), x: l.bbox.x0 / scale, width: viewport.width, height: viewport.height, lineHeight: (l.bbox.y1 - l.bbox.y0) / scale, cells: (l.words ?? []).map(w => ({ x: w.bbox.x0 / scale, width: (w.bbox.x1 - w.bbox.x0) / scale, text: w.text })) };
          if (text && l.confidence > 30 && keep(line)) lines.push(line);
        }
        canvas.width = canvas.height = 0;
        continue;
      }
      for (const [y, row] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
        row.sort((a, b) => a.x - b.x);
        const cells: { x: number; text: string; width: number }[] = [];
        for (const item of row) {
          const previous = cells[cells.length - 1];
          if (previous && item.x - previous.x - previous.width < 14) { previous.text += ' ' + item.text; previous.width = Math.max(previous.width, item.x + item.width - previous.x); }
          else cells.push({ x: item.x, text: item.text, width: item.width });
        }
        const line = { text: row.map(i => i.text).join(' ').replace(/\s+/g, ' ').trim(), page: p, y: y - Math.max(...row.map(i => i.h)), x: row[0].x, width: viewport.width, height: viewport.height, lineHeight: Math.max(...row.map(i => i.h)), cells };
        if (keep(line)) lines.push(line);
      }
    }
    if (lines.reduce((n, l) => n + l.text.length, 0) < 80) throw new Error('Text extraction and OCR could not read this PDF. OCR has already been attempted; try a clearer, upright scan.');
    return { doc, segments: segmentLines(lines), lines };
  } catch (e) { await doc.destroy(); throw e; } finally { await ocr?.terminate(); }
}

export async function extractPdfText(file: Blob, progress: (value: string) => void): Promise<string> {
  const parsed = await readPdf(file, progress);
  try {
    const pages = new Map<number, PdfLine[]>();
    for (const line of parsed.lines) {
      const page = pages.get(line.page) ?? [];
      page.push(line);
      pages.set(line.page, page);
    }
    return [...pages.entries()]
      .sort(([a], [b]) => a - b)
      .map(([page, lines]) => `--- Page ${page} ---\n${linesToMarkdown(lines)}`)
      .join('\n\n')
      .trim();
  } finally {
    await parsed.doc.destroy();
  }
}

const FIGURE = /\b(?:fig(?:ure)?\.?\s*\d|table\s*\d|diagram|graph|grid|shown (?:below|above|opposite)|the (?:table|chart))\b/i;
const MAX_PIXELS = 12_000_000;

/** Crop [top, bottom] of a page (scale-1 units) at high resolution, trimming blank margins but never labels. */
async function cropPage(doc: pdfjs.PDFDocumentProxy, pageNo: number, top: number, bottom: number, lines: PdfLine[]): Promise<string | undefined> {
  try {
  const page = await doc.getPage(pageNo); const base = page.getViewport({ scale: 1 });
  // Cap canvas area so large pages never exceed browser canvas limits.
  const SCALE = Math.min(2, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
  const viewport = page.getViewport({ scale: SCALE });
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d'); if (!ctx) return undefined;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  let y0 = Math.max(0, Math.floor(top * SCALE)); let y1 = Math.min(canvas.height, Math.ceil(bottom * SCALE));
  if (y1 - y0 < 40) return undefined;
  // Detection-only mask: preserve every original pixel in the final crop.
  const detection = document.createElement('canvas'); detection.width = canvas.width; detection.height = canvas.height;
  const scan = detection.getContext('2d'); if (!scan) return undefined;
  scan.drawImage(canvas, 0, 0);
  // Validate on a separate mask of ALL PDF/OCR text, including short introductory stems.
  // Never erase text or intersecting graphic pixels from the image students see.
  const evidence = document.createElement('canvas'); evidence.width = canvas.width; evidence.height = y1 - y0;
  const proof = evidence.getContext('2d'); if (!proof) return undefined;
  proof.drawImage(canvas, 0, y0, canvas.width, y1 - y0, 0, 0, canvas.width, y1 - y0);
  for (const line of lines.filter(l => l.page === pageNo)) {
    for (const cell of line.cells ?? []) {
      proof.fillStyle = '#fff';
      proof.fillRect((cell.x - 1) * SCALE, (line.y - 2) * SCALE - y0, (cell.width + 2) * SCALE, ((line.lineHeight ?? 12) + 5) * SCALE);
    }
  }
  if (isTextOnly(proof.getImageData(0, 0, evidence.width, evidence.height).data, evidence.width, evidence.height)) {
    canvas.width = canvas.height = detection.width = detection.height = evidence.width = evidence.height = 0;
    return undefined;
  }
  for (const line of lines.filter(l => l.page === pageNo)) {
    const text = line.text.trim();
    const prose = (line.cells?.length ?? 1) <= 1 && (text.length > 65 || /^(?:\d{1,2}\s+)?(?:\([a-hivx]+\)\s*)?(?:state|explain|describe|calculate|suggest|give|name|identify|complete|use|write|show|the diagram|fig(?:ure)?\.?\s*\d.*shows|starch is)\b/i.test(text));
    const furniture = !cleanQuestionText(text) || /^[.\s_…]+(?:\[\d+\])?$/.test(text) || /©|UCLES|turn over|DO NOT WRITE IN (?:THIS|THE) MARGIN/i.test(text);
    if (prose || furniture) { scan.fillStyle = '#fff'; for (const cell of line.cells ?? [{ x: line.x ?? 0, width: viewport.width / SCALE, text }]) scan.fillRect(cell.x * SCALE, Math.max(y0, (line.y - 2) * SCALE), (cell.width + 2) * SCALE, Math.max(0, Math.min(y1, (line.y + (line.lineHeight ?? 12) + 3) * SCALE) - Math.max(y0, (line.y - 2) * SCALE))); }
  }
  const bounds = figureInkBounds(scan.getImageData(0, y0, canvas.width, y1 - y0).data, canvas.width, y1 - y0);
  if (!bounds) { canvas.width = canvas.height = 0; return undefined; }
  // Tighten around a table caption: prose immediately above is not part of the table.
  const tableCaption = lines.find(l => l.page === pageNo && /^Table\s+\d+(?:\.\d+)?$/i.test(l.text.trim()) && l.y * SCALE >= y0 + bounds.y && l.y * SCALE < y0 + bounds.y + bounds.height);
  if (tableCaption) {
    const captionTop = Math.max(0, Math.floor(tableCaption.y * SCALE) - 8);
    if (captionTop > y0 + bounds.y) { bounds.height -= captionTop - y0 - bounds.y; bounds.y = captionTop - y0; }
  }
  const { x: sx, width: sw, height: sh } = bounds; const sy = y0 + bounds.y;
  const crop = document.createElement('canvas'); crop.width = sw; crop.height = sh;
  crop.getContext('2d')?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const url = crop.toDataURL('image/png'); canvas.width = canvas.height = 0; return url;
  } catch (e) { console.warn('Figure crop skipped', e); return undefined; }
}

/** Crop range on the page where the figure/table is actually referenced, not always the part's first page. */
function figureRange(ls: PdfLine[], fallback: { page: number; endPage: number; top: number; bottom: number }, pageEnd: (n: number) => number) {
  const caption = ls.find(l => /^\s*(?:fig(?:ure)?\.?|table)\s*\d+(?:\.\d+)?\s*$/i.test(l.text)) ?? ls.find(l => FIGURE.test(l.text));
  const page = caption?.page ?? fallback.page;
  const onPage = ls.filter(l => l.page === page);
  const top = page === fallback.page ? fallback.top : Math.max(0, Math.min(...onPage.map(l => l.y)) - 6);
  const bottom = page === fallback.endPage ? fallback.bottom : pageEnd(page);
  return { page, top, bottom };
}

export async function extractPair(question: Blob, scheme: Blob, progress: (value: string) => void): Promise<PaperQuestion[]> {
  const qp = await readPdf(question, progress);
  try {
    const ms = await readPdf(scheme, progress);
    try {
      if (!qp.segments.length) throw new Error('Question numbers could not be identified. Upload a paper beginning with question 1.');
      const scheme = indexMarkScheme(ms.lines);
      const schemeMarks = indexMarkSchemeMarks(ms.lines);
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
              const firstOwn = s.lines.find(l => /^\s*\(?[a-h]\)/.test(l.text));
              image = await cropPage(qp.doc, s.page, s.top, firstOwn?.page === s.page ? firstOwn.y - 4 : (s.page === s.endPage ? s.bottom : pageEnd(s.page)), qp.lines);
            } else { const r = figureRange(part.lines ?? [], part, pageEnd); image = await cropPage(qp.doc, r.page, r.top, r.bottom, qp.lines); }
          }
          const markValues = [...part.ownText.matchAll(/\[(\d{1,3})\]/g)].map(m => Number(m[1]));
          questions.push({ id: crypto.randomUUID(), number: part.label, text: part.text, page: part.page,
            marks: schemeMarks.get(part.label) ?? markValues.reduce((a, b) => a + b, 0), topic: '', subtopic: '', contentPoint: '', markScheme: lookupScheme(scheme, part.label),
            modelAnswer: '', image, figure, classified: false });
        }
      }
      return questions;
    } finally { await ms.doc.destroy(); }
  } finally { await qp.doc.destroy(); }
}

/** Upgrade saved local crops without changing IDs, answers, schemes or classification. */
export async function recropFigures(file: Blob, questions: PaperQuestion[], progress: (s: string) => void): Promise<PaperQuestion[]> {
  if (!questions.some(q => q.figure)) return questions;
  const qp = await readPdf(file, progress);
  try {
    const result = [...questions];
    for (const seg of qp.segments) {
      const parts = splitParts(seg);
      for (const part of parts) {
        const i = result.findIndex(q => q.number === part.label && q.figure);
        if (i < 0) continue;
        progress(`Updating diagram ${part.label}`);
        const firstOwn = seg.lines.find(l => /^\s*\([a-h]\)/.test(l.text));
        const shared = !FIGURE.test(part.ownText) && FIGURE.test(part.text);
        const pageEnd = (n: number) => qp.lines.find(l => l.page === n)?.height ?? 842;
        const r = shared ? { page: seg.page, top: seg.top, bottom: firstOwn?.page === seg.page ? firstOwn.y - 4 : (seg.page === seg.endPage ? seg.bottom : pageEnd(seg.page)) } : figureRange(part.lines ?? [], part, pageEnd);
        result[i] = { ...result[i], image: await cropPage(qp.doc, r.page, r.top, r.bottom, qp.lines) };
      }
    }
    return result;
  } finally { await qp.doc.destroy(); }
}
