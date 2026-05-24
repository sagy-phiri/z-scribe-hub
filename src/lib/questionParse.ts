// Parse helpers for student-facing question text.
// Strips broken image markdown / base64 / "[Visual: ...]" placeholders,
// and detects/parses markdown-style tables out of raw stems so we can render
// them as real HTML tables instead of leaking pipes to students.

export type ParsedTable = { columns: string[]; rows: string[][] };

export type CleanedQuestion = {
  text: string;
  table: ParsedTable | null;
  extractedImageUrl: string | null;
};

/** Remove image markdown, base64 data URIs, and "[Visual: ...]" notes from text. */
export function stripBadVisualMarkdown(input: string): { text: string; extractedImageUrl: string | null } {
  if (!input) return { text: "", extractedImageUrl: null };
  let s = String(input);
  let extractedImageUrl: string | null = null;

  // ![alt](url) — markdown images. Capture first http(s) one, drop data: URIs.
  s = s.replace(/!\[[^\]]*\]\(([^)]+)\)/g, (_m, url) => {
    if (/^https?:\/\//i.test(url) && !extractedImageUrl) extractedImageUrl = url.trim();
    return "";
  });

  // Bare base64 data URIs
  s = s.replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+/g, "");

  // "[Visual: ...]" / "[Diagram: ...]" / "(Visual ...)" placeholders
  s = s.replace(/\[\s*(Visual|Diagram|Image|Figure)\s*[:\-][^\]]*\]/gi, "");
  s = s.replace(/\(\s*(Visual|Diagram|Image|Figure)\s*[:\-][^)]*\)/gi, "");

  // Lone "<svg ...>...</svg>" leaked into text — drop it
  s = s.replace(/<svg[\s\S]*?<\/svg>/gi, "");

  // Collapse triple+ blank lines
  s = s.replace(/\n{3,}/g, "\n\n").trim();

  return { text: s, extractedImageUrl };
}

/** Detect & extract the first markdown-pipe table from text. Returns the
 *  cleaned text (with the table removed) and the parsed table if any. */
export function extractMarkdownTable(input: string): { text: string; table: ParsedTable | null } {
  if (!input || !input.includes("|")) return { text: input || "", table: null };
  const lines = input.split(/\r?\n/);

  // find a row that has >=2 pipes followed by a separator row of dashes/pipes
  let start = -1;
  let end = -1;
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i];
    const b = lines[i + 1];
    if (/\|.*\|/.test(a) && /^[\s|:-]+$/.test(b) && /-/.test(b)) {
      start = i;
      // include subsequent rows that are pipe rows
      let j = i + 2;
      while (j < lines.length && /\|.*\|/.test(lines[j])) j++;
      end = j;
      break;
    }
  }
  if (start < 0) return { text: input, table: null };

  const splitRow = (r: string) =>
    r
      .replace(/^\s*\|/, "")
      .replace(/\|\s*$/, "")
      .split("|")
      .map((c) => c.trim());

  const columns = splitRow(lines[start]);
  const rows: string[][] = [];
  for (let k = start + 2; k < end; k++) {
    const cells = splitRow(lines[k]);
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }

  const remaining = [...lines.slice(0, start), ...lines.slice(end)].join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text: remaining, table: { columns, rows } };
}

/** Full clean: strip bad visuals + pull out markdown table. */
export function cleanQuestionText(input: string): CleanedQuestion {
  const a = stripBadVisualMarkdown(input);
  const b = extractMarkdownTable(a.text);
  return { text: b.text, table: b.table, extractedImageUrl: a.extractedImageUrl };
}

/** A question has parts if `question_parts` array exists and has items, or
 *  question_format is "stem_parts". */
export function hasParts(q: any): boolean {
  if (!q) return false;
  if (q.question_format === "stem_parts") return Array.isArray(q.question_parts) && q.question_parts.length > 0;
  return Array.isArray(q.question_parts) && q.question_parts.length > 0;
}

/** Detect parts embedded inside a single question_text blob: "(a) ... (b) ..." */
export function detectInlineParts(text: string): { stem: string; parts: { id: string; label: string; question_text: string }[] } | null {
  if (!text) return null;
  // Look for at least two part markers like (a) (b) at line starts or after whitespace
  const re = /(^|\n|\s)\(([a-h])\)\s/g;
  const matches: { idx: number; id: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    matches.push({ idx: m.index + m[1].length, id: m[2] });
  }
  if (matches.length < 2) return null;

  const stem = text.slice(0, matches[0].idx).trim();
  const parts = matches.map((mm, i) => {
    const start = mm.idx + 4; // skip "(x) "
    const end = i + 1 < matches.length ? matches[i + 1].idx : text.length;
    return {
      id: mm.id,
      label: `(${mm.id})`,
      question_text: text.slice(start, end).trim(),
    };
  });
  return { stem, parts };
}
