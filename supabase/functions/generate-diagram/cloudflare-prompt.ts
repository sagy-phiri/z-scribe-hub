const PRINT_TEMPLATE = "Official printed Cambridge IGCSE examination paper figure. A flat 2D technical black ink line drawing on solid pure white paper. Uniform thin black outlines, pure white fill, razor-sharp monochrome line art, completely flat two-dimensional schematic, zero shading, textbook print illustration. Diagram showing: ";
export const CLOUDFLARE_PROMPT_LIMIT = 1800;

const FIGURE = "(?:fig(?:ure)?\\.?\\s*\\d*(?:\\.\\d+)?|diagram|graph|apparatus|cross[- ]section|circuit|drawing|illustration|schematic)";
const DEPICTS = new RegExp(`\\b${FIGURE}\\s*(?:[A-Z]\\b\\s*)?(?:below\\s*|above\\s*|shown\\s*)?(?:shows?|depicts?|illustrates?|represents?|consists? of)\\s+(.+)`, "i");
const DIRECT = new RegExp(`(?:\\b(?:draw|show|create|generate|sketch)\\s+(?:a|an|the)?\\s*(?:clean\\s+|labelled\\s+|labeled\\s+|technical\\s+)*${FIGURE}\\s+(?:of|showing|depicting)\\s+|\\b${FIGURE}\\s+(?:of|showing|depicting)\\s+)(.+)`, "i");
const NARRATIVE = /\b(?:student|teacher|farmer|character|story|village|school trip|decorative|background scenery|poster|watermark)\b|\b(?:calculate|explain|state|describe|identify|suggest|answer)\b|\?$/i;
const PHYSICAL_DETAIL = /\b(?:connected|series|parallel|axis|axes|plotted|coordinates|scale|voltage|resistor|battery|switch|wire|electrode|beaker|tube|flask|lens|ray|arrow|membrane|wall|nucleus|vessel|chamber|valve|root|leaf|stem|cross[- ]section|label|leader line)\b/i;

function tidy(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

function sentences(value: string): string[] {
  // Keep Fig. 2.1 and decimal measurements intact when splitting sentences.
  return value.replace(/\bFig\./gi, "Figure").split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map(tidy).filter(Boolean);
}

function section(prompt: string, name: string, next: string): string {
  return prompt.match(new RegExp(`(?:^|\\n)${name}:\\s*([\\s\\S]*?)(?=\\n${next}:|$)`, "i"))?.[1]?.trim() || "";
}

/** Remove narrative actors and answer tasks without losing the apparatus or experiment. */
function physicalDescription(value: string): string {
  return tidy(value
    .replace(/(?:[,;:]\s*|\s+and\s+)(?:calculate|explain|state|describe|identify|suggest|answer)\b.*$/i, "")
    .replace(/\s+(?:while|where|as)\s+(?:a |an |the )?(?:student|teacher|farmer|boy|girl)\b.*$/i, "")
    .replace(/\b(?:a |an |the )?(?:student|teacher|farmer|boy|girl)\s+(?:used|uses|using)\s+to\b/gi, "used to")
    .replace(/\s+by\s+(?:a |an |the )?(?:student|teacher|farmer|boy|girl)\b/gi, "")
    .replace(/\b(?:a |an |the )?(?:student|teacher|farmer|boy|girl)\s+/gi, "")
    .replace(/\s*\b(?:decorative background|background scenery|watermark|poster)\b.*$/i, ""));
}

/** Extract physical content only; question stories and mark-scheme prose are not image subjects. */
export function extractCloudflareFigureSubject(prompt: string): string {
  const request = section(prompt, "Diagram request", "Hard requirements");
  const question = section(prompt, "Question text, if available", "Diagram request");
  const source = request || prompt.replace(/(?:^|\n)Hard requirements:[\s\S]*$/i, "")
    .replace(/^\s*(?:Create ONE clean|Subject:|Topic:|Subtopic:|Visual type:|Question text, if available:)[^\n]*/gim, "");
  const parts = sentences(`${source}\n${question}`);
  const descriptions = parts.flatMap((part) => {
    const match = part.match(DEPICTS) || part.match(DIRECT);
    if (!match?.[1]) return [];
    const subject = physicalDescription(match[1]);
    return subject ? [subject] : [];
  });
  const details = parts.filter((part) => !NARRATIVE.test(part) && PHYSICAL_DETAIL.test(part)
    && !DEPICTS.test(part) && !DIRECT.test(part)
    && !/^(?:Draw the figure this exam|Use labels only|The question asks|Put ONLY|Do NOT|Use clear)/i.test(part));
  const fallback = sentences(`${source}\n${question}`).filter((part) => !NARRATIVE.test(part)
    && !/^(?:Draw the figure this exam|No question text|Output one|Use labels only)/i.test(part));
  const selected = descriptions.length ? [...descriptions, ...details] : fallback;
  return [...new Set(selected)].join(" ").trim() || "the physical apparatus or structure referenced by the question, without any people or scenery";
}

function cap(value: string, limit: number): string {
  const points = Array.from(value);
  if (points.length <= limit) return value;
  const clipped = points.slice(0, limit).join("");
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > limit * 0.8 ? clipped.slice(0, boundary) : clipped).trimEnd();
}

export function buildCloudflareDiagramPrompt(prompt: string): string {
  const letterRule = prompt.match(/The question asks for letter labels\.[^\n]*/i)?.[0];
  const labelRules = letterRule ? [letterRule] : sentences(section(prompt, "Diagram request", "Hard requirements") || prompt)
    .filter((part) => /\b(?:label(?:led|ed|s|ling)?|leader lines?)\b/i.test(part)
      && !NARRATIVE.test(part) && !/^Use labels only/i.test(part));
  // Reserve space for labels before clipping the physical description, not afterwards.
  const labels = cap(tidy([...new Set(labelRules)].join(" ")), 650);
  const suffix = labels ? ` Label instructions: ${labels}` : "";
  const available = CLOUDFLARE_PROMPT_LIMIT - Array.from(PRINT_TEMPLATE + suffix).length;
  return PRINT_TEMPLATE + cap(extractCloudflareFigureSubject(prompt), available) + suffix;
}