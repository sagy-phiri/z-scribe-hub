export function parseJson<T = unknown>(text: string): T | null {
  const cleaned = String(text ?? "").replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try extracting a JSON object or array from surrounding text.
  }
  for (const [open, close] of [["{", "}"], ["[", "]"]] as const) {
    const start = cleaned.indexOf(open);
    const end = cleaned.lastIndexOf(close);
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // Continue to report invalid JSON.
      }
    }
  }
  return null;
}
