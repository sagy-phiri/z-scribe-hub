// Small models rarely return clean JSON: they wrap it in ```json fences, prefix
// it with reasoning (<think>…</think> on deepseek-r1), or run out of tokens
// mid-array. These helpers rescue whatever usable JSON is in the reply.

/** Strip reasoning blocks and markdown fences, then return the outermost JSON value. */
export function cleanJsonText(raw: string): string {
  let s = raw ?? "";
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, "");
  s = s.replace(/<\|[^|]*\|>/g, "");
  s = s.replace(/```(?:json)?/gi, "```").replace(/```/g, "\n");
  const firstObj = s.indexOf("{");
  const firstArr = s.indexOf("[");
  const start =
    firstObj === -1 ? firstArr : firstArr === -1 ? firstObj : Math.min(firstObj, firstArr);
  if (start === -1) return s.trim();
  const lastObj = s.lastIndexOf("}");
  const lastArr = s.lastIndexOf("]");
  const end = Math.max(lastObj, lastArr);
  return (end > start ? s.slice(start, end + 1) : s.slice(start)).trim();
}

/** Every complete top-level `{...}` object inside a (possibly truncated) string. */
export function salvageObjects(raw: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  let depth = 0;
  let objStart = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === "}") {
      if (depth > 0) depth--;
      if (depth === 0 && objStart !== -1) {
        try {
          const obj = JSON.parse(raw.slice(objStart, i + 1)) as Record<string, unknown>;
          if (obj && typeof obj === "object") out.push(obj);
        } catch {
          /* skip */
        }
        objStart = -1;
      }
    }
  }
  return out;
}

/**
 * Pull the `questions` array out of a model reply, tolerating fences, prose,
 * a bare array, a single bare question object, or a truncated response.
 */
export function extractQuestionItems(raw: string): Record<string, unknown>[] {
  const cleaned = cleanJsonText(raw);
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.questions)) return obj.questions as Record<string, unknown>[];
      if (obj.question_number || obj.question_text) return [obj];
    }
  } catch {
    /* fall through to salvage */
  }
  // Truncated or malformed: keep every complete question object we can find.
  // Scan from inside the array when the wrapper object never closed.
  const arrayStart = cleaned.indexOf("[");
  const scanFrom = arrayStart === -1 ? cleaned : cleaned.slice(arrayStart + 1);
  const isQuestion = (o: Record<string, unknown>) =>
    "question_number" in o || "question_text" in o || "max_marks" in o;
  const inner = salvageObjects(scanFrom).filter(isQuestion);
  if (inner.length > 0) return inner;
  return salvageObjects(cleaned).filter(isQuestion);
}
