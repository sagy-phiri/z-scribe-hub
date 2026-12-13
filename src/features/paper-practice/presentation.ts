/** Clean the practice copy, never the preserved PDF. Keep scientific symbols and genuine prose. */
export function cleanQuestionText(text: string): string {
  return text.split('\n').map(line => {
    if (/trace\s*id|papa\s*cambridge|re[- ]?uploading|mirroring|re[- ]?hosting|licensed for hosting|downloaded from|unauthorised and traceable|\bDFD\b/i.test(line)) return '';
    const cleaned = line.replace(/DO NOT WRITE IN (?:THIS|THE) MARGIN/gi, '').replace(/\[Total\s*:\s*\d+\]/gi, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/[.․…_]{4,}/g, '').replace(/\s*\[\d{1,3}\]\s*$/g, '').trim();
    if (/^[\s,;*]+$/.test(cleaned)) return '';
    const letters = cleaned.match(/\p{L}/gu) ?? [];
    const odd = letters.filter(c => !/[A-Za-zα-ωΑ-Ω]/.test(c)).length;
    if (letters.length >= 5 && odd / letters.length > 0.45 && !/\b[A-Za-z]{3,}\b/.test(cleaned)) return '';
    if (/^[\d\s*,*]+$/.test(cleaned) && cleaned.replace(/\D/g, '').length >= 10) return '';
    return cleaned;
  }).filter(Boolean).join('\n').trim();
}

/** Reflow PDF wraps, retain lists/tables, and isolate the selected part in legacy text. */
export function readableQuestion(text: string, number: string): string {
  const lines = cleanQuestionText(text).split('\n');
  const part = number.replace(/^\d+/, '');
  const marker = /^\s*(\([a-h]\)(?:\([ivx]+\))?|\([ivx]+\))\s*/;
  let selected = false; const kept: string[] = [];
  for (const line of lines) {
    const m = line.match(marker);
    if (part && m) {
      const matches = m[1] === part || (part.endsWith(m[1]) && /^\([ivx]+\)$/.test(m[1]));
      if (selected && !matches) break;
      if (!matches) continue;
      if (selected) break;
      selected = true; kept.push(line.slice(m[0].length)); continue;
    }
    kept.push(line);
  }
  const out: string[] = []; let paragraph = '';
  const flush = () => { if (paragraph) { out.push(paragraph); paragraph = ''; } };
  for (const line of kept) {
    if (!line.trim()) { flush(); continue; }
    if (/^\s*\|/.test(line)) { flush(); out.push(line); continue; }
    if (/^[•●]\s|^[-*]\s/.test(line)) { flush(); out.push(line.replace(/^[•●]\s*/, '- ')); continue; }
    if (/^Table\s+\d+(?:\.\d+)?$/i.test(line)) { flush(); out.push(`**${line}**`); continue; }
    if (selected && /^(?:Describe|Explain|Predict|Calculate|State|Complete|Suggest|Name|Identify)\b/.test(line)) flush();
    paragraph = paragraph ? `${paragraph} ${line}` : line;
    if (/[.!?:]$/.test(line)) flush();
  }
  flush();
  return out.join('\n\n').replace(/(\|[^\n]+)\n\n(?=\|)/g, '$1\n').replace(/(- [^\n]+)\n\n(?=- )/g, '$1\n');
}

export function questionStep(key: string, index: number, total: number, editing: boolean, blocked: boolean): number {
  if (editing || blocked || total < 1) return index;
  if (key === 'ArrowRight') return Math.min(total - 1, index + 1);
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  return index;
}

export function questionContent(text: string, number: string): { context: string; prompt: string } {
  const part = number.replace(/^\d+/, '');
  const lines = text.split('\n');
  const start = part ? lines.findIndex(line => line.trim().startsWith(part)) : -1;
  if (start < 0) return { context: '', prompt: readableQuestion(text, number) };
  return { context: readableQuestion(lines.slice(0, start).join('\n'), ''), prompt: readableQuestion(lines.slice(start).join('\n'), number) };
}
/** Groups consecutive parts of one printed question only when they share the same paper and subtopic. */
export function groupBySubtopic<T extends { number: string; subtopic?: string; topic?: string; topicCode?: string; subtopicCode?: string; paper?: { id?: string } }>(items: T[]): T[][] {
  const root = (n: string) => n.match(/^\s*(\d+)/)?.[1] ?? n;
  const key = (q: T) => `${q.paper?.id ?? ''}|${root(q.number)}|${(q.topicCode || q.topic || '').toLowerCase()}|${(q.subtopicCode || q.subtopic || '').toLowerCase()}`;
  const groups: T[][] = [];
  for (const q of items) {
    const last = groups[groups.length - 1];
    if (last && q.subtopic && key(last[0]) === key(q)) last.push(q); else groups.push([q]);
  }
  return groups;
}
