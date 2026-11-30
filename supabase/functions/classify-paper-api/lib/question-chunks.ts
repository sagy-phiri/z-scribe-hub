// Splits raw past-paper text into discrete question blocks using regex on
// question-number patterns ("Question 1", "1.", "1(a)", "2 (b)").

export type PageText = { num: number; text: string };

export type QuestionBlock = {
  /** Top-level question label, e.g. "1". */
  label: string;
  /** 1-based page of the question paper where the block starts. */
  page: number;
  text: string;
};

const QUESTION_START =
  /^[ \t]*(?:Question\s+)?(\d{1,2})[ \t]*(?:[.)]|\(\s*[a-z]\s*\)|:)?(?=[ \t]|$)/i;

/** Split the page-tagged text of a paper into per-question blocks. */
export function splitQuestionBlocks(pages: PageText[]): QuestionBlock[] {
  const blocks: QuestionBlock[] = [];
  let current: QuestionBlock | null = null;
  let lastNum = 0;

  for (const page of pages) {
    for (const line of page.text.split(/\r?\n/)) {
      const m = QUESTION_START.exec(line);
      const n = m ? Number(m[1]) : NaN;
      const isStart =
        Boolean(m) &&
        Number.isFinite(n) &&
        n === lastNum + 1 &&
        line.trim().length > String(n).length;

      if (isStart) {
        if (current && current.text.trim()) blocks.push(current);
        lastNum = n;
        current = { label: String(n), page: page.num, text: line };
      } else if (current) {
        current.text += "\n" + line;
      }
    }
  }
  if (current && current.text.trim()) blocks.push(current);

  // Fallback: no recognisable numbering — chunk by size so the run still works.
  if (blocks.length === 0) {
    const all = pages.map((p) => p.text).join("\n");
    const size = 6000;
    for (let i = 0, k = 1; i < all.length; i += size, k++) {
      blocks.push({ label: `part ${k}`, page: pages[0]?.num ?? 1, text: all.slice(i, i + size) });
    }
  }

  // Denoise, then SPLIT (never truncate) blocks that are too big for one call —
  // truncating silently threw away the later sub-parts of long questions.
  const out: QuestionBlock[] = [];
  for (const b of blocks) {
    const text = denoise(b.text);
    if (text.length <= MAX_BLOCK_CHARS) {
      out.push({ ...b, text });
      continue;
    }
    const parts = Math.ceil(text.length / MAX_BLOCK_CHARS);
    for (let i = 0; i < parts; i++) {
      out.push({
        ...b,
        label: i === 0 ? b.label : `${b.label} (cont. ${i + 1})`,
        text: text.slice(i * MAX_BLOCK_CHARS, (i + 1) * MAX_BLOCK_CHARS),
      });
    }
  }
  return out;
}

const MAX_BLOCK_CHARS = 4000;


/**
 * Past-paper PDFs are full of scanner noise: answer-line dots, barcode glyphs,
 * "DO NOT WRITE IN THIS MARGIN", watermarks. It bloats the prompt past the
 * model's context window and drowns the actual question.
 */
export function denoise(text: string): string {
  const junk =
    /papacambridge|downloaded from|licensed for hosting|re-uploading|trace id|do not write in this margin|cambridge university press|\[turn over\]?|^\s*\*[\s\d*]+\*\s*$/i;

  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    // Collapse runs of answer-line dots into a short marker.
    let line = raw.replace(/[.·]{6,}/g, " …… ").replace(/[_]{6,}/g, " …… ");
    line = line.replace(/[\u0080-\uFFFF]{4,}/g, " ").trim();
    if (!line) continue;
    if (junk.test(line)) continue;
    // Drop lines that are almost entirely punctuation/noise.
    const letters = line.replace(/[^A-Za-z0-9]/g, "").length;
    if (letters < 3) continue;
    if (lines[lines.length - 1] === line) continue;
    lines.push(line);
  }
  return lines.join("\n");
}

/**
 * Pull the slice of the markers' report / mark scheme that belongs to a
 * question number, so each AI call only carries the answers it needs.
 */
export function markSchemeSliceFor(markSchemeText: string, label: string): string {
  const cleaned = denoise(markSchemeText);
  const n = Number(label.replace(/\D/g, ""));
  if (!Number.isFinite(n) || n === 0) return clamp(cleaned, 2500);

  const lines = cleaned.split(/\r?\n/);
  const startIdx = lines.findIndex((l) => new RegExp(`^\\s*(?:Question\\s+)?${n}\\b`, "i").test(l));
  if (startIdx === -1) return clamp(cleaned, 2500);

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (new RegExp(`^\\s*(?:Question\\s+)?${n + 1}\\b`, "i").test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  return clamp(lines.slice(startIdx, endIdx).join("\n"), 2500);
}

function clamp(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) : s;
}
