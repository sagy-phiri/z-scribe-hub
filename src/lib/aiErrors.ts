// Friendly translations of raw AI/provider/edge-function errors.
// Used by both admin (AdminAI) and student-facing pages (Chat, Scanner, etc.).

export interface FriendlyError {
  title: string;       // short status, e.g. "Rate limited"
  message: string;     // human-readable explanation
  hint?: string;       // optional fix/next step (admin-oriented)
  severity: "info" | "warning" | "error";
  code?: number;       // HTTP status if known
}

const SAFE_FALLBACK: FriendlyError = {
  title: "AI temporarily unavailable",
  message: "AI help is paused for a moment. You can still use saved summaries, practice questions, and your notes.",
  severity: "warning",
};

function extractStatus(raw: string): number | undefined {
  const m = raw.match(/\b(4\d\d|5\d\d)\b/);
  return m ? Number(m[1]) : undefined;
}

function safeJson(raw: string): any {
  try {
    const start = raw.indexOf("{");
    if (start === -1) return null;
    return JSON.parse(raw.slice(start));
  } catch {
    return null;
  }
}

/**
 * Turn anything (Error, string, supabase error, raw provider JSON) into a friendly message.
 * Safe to call with null/undefined.
 */
export function humanizeAiError(input: unknown): FriendlyError {
  if (!input) return SAFE_FALLBACK;

  const raw =
    typeof input === "string"
      ? input
      : (input as any)?.message ?? (input as any)?.error ?? JSON.stringify(input);

  const text = String(raw);
  const lower = text.toLowerCase();
  const code = extractStatus(text);
  const parsed = safeJson(text);
  const innerMsg: string = parsed?.error?.message ?? parsed?.message ?? "";

  // Rate limit
  if (code === 429 || lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("quota")) {
    return {
      title: "Rate limited",
      message: "Too many AI requests right now. Please wait a minute and try again.",
      hint: "Provider is throttling. Lower request volume or add another provider key.",
      severity: "warning",
      code: 429,
    };
  }

  // Payment / credits
  if (
    code === 402 ||
    lower.includes("credits") ||
    lower.includes("credit") ||
    lower.includes("payment required") ||
    lower.includes("billing") ||
    lower.includes("balance") ||
    lower.includes("insufficient")
  ) {
    return {
      title: "AI credits exhausted",
      message: "Today's AI quota is used up. You can still revise saved summaries and questions.",
      hint: "Z-Scribe will use local syllabus formatting when paid AI is unavailable.",
      severity: "error",
      code: 402,
    };
  }

  // Auth / key
  if (code === 401 || code === 403 || lower.includes("unauthorized") || lower.includes("invalid api key") || lower.includes("forbidden")) {
    return {
      title: "Invalid or missing API key",
      message: "AI help is temporarily unavailable.",
      hint: "Check the provider's API key in Project Secrets — it may be missing, revoked, or out of scope.",
      severity: "error",
      code: code ?? 401,
    };
  }

  // Model not found
  if (code === 404 || lower.includes("model not found") || lower.includes("no endpoints") || lower.includes("not a valid model")) {
    return {
      title: "Model not available",
      message: "The selected AI model isn't reachable right now. Trying another option.",
      hint: "Update the model ID for this provider — the one configured was rejected (404).",
      severity: "error",
      code: 404,
    };
  }

  // Timeouts
  if (lower.includes("timed out") || lower.includes("timeout") || lower.includes("etimedout")) {
    return {
      title: "Request timed out",
      message: "The AI took too long to respond. Please try again.",
      hint: "Provider is slow or unreachable. A retry usually fixes it.",
      severity: "warning",
    };
  }

  // Server error
  if (code && code >= 500) {
    return {
      title: "AI provider error",
      message: "The AI service hit a temporary glitch. Please try again in a moment.",
      hint: innerMsg || `Upstream returned ${code}.`,
      severity: "error",
      code,
    };
  }

  // Network / abort
  if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("aborted")) {
    return {
      title: "Connection problem",
      message: "Can't reach the AI right now. Check your internet and try again.",
      severity: "warning",
    };
  }

  // Edge function non-2xx
  if (lower.includes("non-2xx") || lower.includes("functionsfetcherror")) {
    return {
      title: "Service unavailable",
      message: "AI helper isn't responding. Please try again shortly.",
      hint: innerMsg || text.slice(0, 200),
      severity: "warning",
    };
  }

  // Fallback — surface inner provider message if short and human-ish
  if (innerMsg && innerMsg.length < 160) {
    return {
      title: "AI error",
      message: innerMsg,
      severity: "error",
      code,
    };
  }

  return SAFE_FALLBACK;
}

/** Short one-line label for compact UI (e.g. admin provider card). */
export function humanizeAiErrorShort(input: unknown): string {
  const f = humanizeAiError(input);
  return f.code ? `${f.title} (${f.code}) — ${f.message}` : `${f.title} — ${f.message}`;
}
