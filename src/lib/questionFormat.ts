// Display-only formatting helpers for question stems, explanations,
// and other read-only learner-facing text. NEVER apply inside an editable
// textarea/input — admins must still be able to edit the raw stored text.

const SUP_MAP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "-": "⁻", "+": "⁺",
};
const SUB_MAP: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
};

function toSup(digits: string) {
  return digits.split("").map(c => SUP_MAP[c] ?? c).join("");
}
function toSub(digits: string) {
  return digits.split("").map(c => SUB_MAP[c] ?? c).join("");
}

/**
 * Convert plain-text math/chem notation into textbook-style unicode.
 *   x^3 -> x³ ; cm^2 -> cm² ; 10^-3 -> 10⁻³ ; H2O -> H₂O ; CO2 -> CO₂
 * Safe on already-formatted strings (idempotent for typical inputs).
 */
export function formatQuestionText(input: string | null | undefined): string {
  if (!input) return "";
  let s = String(input);

  // Powers: token^(-?digits)  — works after letters, digits, ), units
  s = s.replace(/([A-Za-z0-9)\]])\^(-?\d+)/g, (_m, base, exp) => `${base}${toSup(exp)}`);

  // Chemical subscripts: an uppercase letter optionally followed by a lowercase
  // letter, then a small digit run (1–3) that isn't part of a larger number.
  // Apply twice in case of formulae like Na2CO3 (matches Na2 then CO3).
  const chem = (str: string) =>
    str.replace(/\b([A-Z][a-z]?)(\d{1,3})(?![\d.])/g, (_m, sym, n) => `${sym}${toSub(n)}`);
  s = chem(s);
  s = chem(s);

  return s;
}

/**
 * Adaptive class name for question stem display based on length.
 * Returned string is suitable for the OUTER container — caller appends layout.
 */
export function getQuestionTextClass(text: string | null | undefined): string {
  const len = (text || "").length;
  if (len < 120) return "text-lg sm:text-xl leading-relaxed";
  if (len < 300) return "text-base sm:text-lg leading-relaxed";
  if (len < 600) return "text-sm sm:text-base leading-relaxed";
  // very long — caller should also clamp height
  return "text-sm leading-snug";
}

/**
 * For very long stems we want a scrollable box so layouts don't blow up.
 */
export function isLongQuestion(text: string | null | undefined): boolean {
  return (text || "").length > 600;
}
