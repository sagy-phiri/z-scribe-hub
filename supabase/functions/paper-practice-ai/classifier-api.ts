export type PaperClassificationInput = {
  id: string;
  number?: string;
  page?: number;
  text: string;
  marks: number;
  markScheme: string;
};

type ClassificationRequest = {
  baseUrl: string;
  apiKey: string;
  subject: string;
  questions: PaperClassificationInput[];
  signal?: AbortSignal;
  timeoutMs?: number;
  requestId?: string;
};

export class ClassificationApiError extends Error {
  constructor(message: string, readonly status = 503) {
    super(message);
    this.name = "ClassificationApiError";
  }
}

function errorMessage(status: number): string {
  if (status === 400) {
    return "The paper-sorting API could not read this question batch. Your paper is saved; retry sorting.";
  }
  if (status === 401 || status === 403) {
    return "The paper-sorting API rejected its server credentials. Your paper is saved; contact support.";
  }
  if (status === 429) {
    return "The paper-sorting API is rate-limited or out of quota. Your paper is saved; wait a moment and retry.";
  }
  if (status === 546) {
    return "The paper-sorting API temporarily ran out of resources. Your paper is saved; retry sorting shortly.";
  }
  if (status === 504) {
    return "The AI took too long to sort this batch. Your paper is saved; retry sorting shortly.";
  }
  return "The paper-sorting API is temporarily unavailable. Your paper is saved; retry sorting shortly.";
}

function responseErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    const text = body.error;
    if (/no syllabus found|does not have a matching syllabus/i.test(text)) {
      return "The syllabus mapper does not have a matching syllabus for this subject. Your paper is saved; add the syllabus and retry.";
    }
    if ("source" in body && body.source === "syllabus-mapper") return text;
    if ("source" in body && body.source === "ollama") return text;
    if (/syllabus mapper is not configured/i.test(text)) return text;
  }
  return errorMessage(status);
}

export async function requestPaperClassification({
  baseUrl,
  apiKey,
  subject,
  questions,
  signal,
  timeoutMs = 75_000,
  requestId,
}: ClassificationRequest): Promise<unknown> {
  if (!baseUrl || !apiKey) {
    throw new ClassificationApiError(
      "The paper-sorting API is not configured on the server. Your paper is saved; contact support.",
    );
  }

  const markScheme = questions
    .map((question) => `Question ${question.number?.trim() || question.id}\n${question.markScheme}`)
    .join("\n\n");
  if (!markScheme.replace(/Question [^\n]+/g, "").trim()) {
    throw new ClassificationApiError(
      "A matched mark scheme is required before AI can sort this paper.",
      400,
    );
  }

  const controller = new AbortController();
  const abortFromRequest = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromRequest();
  signal?.addEventListener("abort", abortFromRequest, { once: true });
  const timeout = setTimeout(() => controller.abort("timeout"), timeoutMs);

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/functions/v1/classify-paper-api`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        ...(requestId ? { "x-request-id": requestId } : {}),
      },
      body: JSON.stringify({
        subject,
        questions: questions.map(({ id, number, page, text, marks }) => ({
          id,
          question_number: number,
          page_number: page,
          text,
          marks,
        })),
        markScheme,
        preserveInputIds: true,
      }),
      signal: controller.signal,
    });
    const raw = await response.text();
    let body: unknown = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      // Handled below as an invalid API response without exposing provider output.
    }
    if (!response.ok) {
      throw new ClassificationApiError(responseErrorMessage(body, response.status), response.status);
    }
    if (!body || typeof body !== "object" || !Array.isArray((body as { classifiedQuestions?: unknown }).classifiedQuestions)) {
      throw new ClassificationApiError(
        "The paper-sorting API returned an incomplete result. Your paper is saved; retry sorting.",
      );
    }
    return body;
  } catch (error) {
    if (error instanceof ClassificationApiError) throw error;
    if (controller.signal.aborted) {
      throw new ClassificationApiError(
        signal?.aborted
          ? "Paper sorting was cancelled. Your paper and completed questions are saved."
          : "The paper-sorting API took too long to respond. Your paper is saved; retry sorting.",
        504,
      );
    }
    throw new ClassificationApiError(
      "The paper-sorting API could not be reached. Your paper is saved; check your connection and retry.",
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromRequest);
  }
}
