/** Clean the practice copy, never the preserved PDF. Keep scientific symbols and genuine prose. */
export function cleanQuestionText(text: string): string {
  return text.split('\n').map(line => {
    if (/trace\s*id|papa\s*cambridge|re[- ]?uploading|mirroring|re[- ]?hosting|licensed for hosting|downloaded from|unauthorised and traceable|\bDFD\b/i.test(line)) return '';
    const cleaned = line.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/[.․…_]{4,}/g, '').replace(/\s*\[\d{1,3}\]\s*$/g, '').trim();
    const letters = cleaned.match(/\p{L}/gu) ?? [];
    const odd = letters.filter(c => !/[A-Za-zα-ωΑ-Ω]/.test(c)).length;
    if (letters.length >= 5 && odd / letters.length > 0.45 && !/\b[A-Za-z]{3,}\b/.test(cleaned)) return '';
    if (/^[\d\s*,*]+$/.test(cleaned) && cleaned.replace(/\D/g, '').length >= 10) return '';
    return cleaned;
  }).filter(Boolean).join('\n').trim();
}

export function questionStep(key: string, index: number, total: number, editing: boolean, blocked: boolean): number {
  if (editing || blocked || total < 1) return index;
  if (key === 'ArrowRight') return Math.min(total - 1, index + 1);
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  return index;
}