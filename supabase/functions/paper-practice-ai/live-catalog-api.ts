export class LiveCatalogueApiError extends Error {
  constructor(message: string, readonly status = 503) {
    super(message);
    this.name = "LiveCatalogueApiError";
  }
}

type LiveCatalogueRequest = {
  baseUrl: string;
  apiKey: string;
  endpoint: "questions" | "mark";
  body?: { paperId: string; questionNumber: string; studentAnswer: string };
  signal?: AbortSignal;
};

export async function requestLiveCatalogue({
  baseUrl,
  apiKey,
  endpoint,
  body,
  signal,
}: LiveCatalogueRequest): Promise<unknown> {
  if (!baseUrl || !apiKey) {
    throw new LiveCatalogueApiError(
      "The live question service is not configured. Set CLASSIFIER_SERVICE_URL and ZSCRIBE_CLASSIFIER_API_KEY in Supabase.",
      503,
    );
  }

  let url: URL;
  try {
    url = new URL(`${baseUrl.replace(/\/+$/, "")}/api/public/v1/${endpoint}`);
  } catch {
    throw new LiveCatalogueApiError("The live question service URL is invalid.", 503);
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new LiveCatalogueApiError("The live question service URL must use HTTP or HTTPS.", 503);
  }

  const controller = new AbortController();
  const abortFromRequest = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromRequest();
  signal?.addEventListener("abort", abortFromRequest, { once: true });
  const timeout = setTimeout(() => controller.abort("timeout"), endpoint === "questions" ? 20_000 : 60_000);
  try {
    const response = await fetch(url.toString(), {
      method: endpoint === "questions" ? "GET" : "POST",
      headers: {
        "x-api-key": apiKey,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const text = await response.text();
    if (text.length > 5_000_000) {
      throw new LiveCatalogueApiError("The live question service returned an oversized response.", 502);
    }

    let result: unknown;
    try {
      result = text ? JSON.parse(text) : undefined;
    } catch {
      throw new LiveCatalogueApiError("The live question service returned invalid JSON.", 502);
    }
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "The live question service rejected its server API key. Check ZSCRIBE_CLASSIFIER_API_KEY."
        : result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : `The live question service returned HTTP ${response.status}.`;
      throw new LiveCatalogueApiError(message, response.status);
    }
    if (result === undefined) {
      throw new LiveCatalogueApiError("The live question service returned an empty response.", 502);
    }
    return result;
  } catch (error) {
    if (error instanceof LiveCatalogueApiError) throw error;
    if (controller.signal.aborted) {
      throw new LiveCatalogueApiError(
        signal?.aborted ? "The live question request was cancelled." : "The live question service timed out.",
        504,
      );
    }
    throw new LiveCatalogueApiError("The live question service could not be reached.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromRequest);
  }
}
