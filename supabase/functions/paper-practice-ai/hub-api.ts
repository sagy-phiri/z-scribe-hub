const HUB_URL = "https://zscribe-s.lovable.app";

export interface HubClassificationPayload {
  uploadId: string;
  attemptId: string;
  subject: string;
  paperText: string;
  markSchemeText: string;
  paperPdfName: string;
  sourceText?: string;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function friendlyHttpError(status: number): string {
  if (status === 400) return "The Hub could not accept this subject or paper text. Check the selected syllabus and PDFs.";
  if (status === 401) return "The Hub rejected its integration key. Ask an administrator to verify the server configuration.";
  if (status === 503) return "The Hub could not verify its API key right now. Please try again later.";
  return "The Hub could not classify this paper. Your uploaded files and saved questions are preserved.";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function redactMessage(value: unknown, apiKey: string): string {
  const message = typeof value === "string" ? value : "";
  return message
    .replaceAll(apiKey, "[redacted]")
    .replace(/bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/(?:x-api-key|api[_ -]?key)\s*[:=]\s*\S+/gi, "API key [redacted]")
    .slice(0, 1000);
}

function redactKeyFromPayload(value: unknown, apiKey: string): unknown {
  if (typeof value === "string") return value.replaceAll(apiKey, "[redacted]");
  if (Array.isArray(value)) return value.map((item) => redactKeyFromPayload(item, apiKey));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redactKeyFromPayload(item, apiKey)]),
    );
  }
  return value;
}

function ndjsonEvent(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(value)}\n`);
}

export async function requestHubSyllabi(apiKey: string, signal?: AbortSignal): Promise<Response> {
  if (!apiKey) return jsonResponse({ error: "Paper classification is not configured. Configure ZSCRIBE_CLASSIFIER_API_KEY or ZSCRIBE_HUB_API_KEY as a server secret." }, 503);

  let response: Response;
  try {
    response = await fetch(`${HUB_URL}/api/public/v1/syllabi`, {
      method: "GET",
      headers: { "x-api-key": apiKey, Accept: "application/json" },
      signal,
    });
  } catch (error) {
    console.error("[paper-practice-ai] Hub syllabus request failed", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return jsonResponse({ error: "Could not reach the Hub syllabus service. Check your connection and retry." }, 503);
  }

  if (!response.ok) {
    console.warn("[paper-practice-ai] Hub syllabus request rejected", { status: response.status });
    return jsonResponse({ error: friendlyHttpError(response.status) }, response.status);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body) || !Array.isArray(body.subjects)) {
    return jsonResponse({ error: "The Hub returned an invalid syllabus list." }, 502);
  }
  const subjects = body.subjects.flatMap((subject) =>
    isRecord(subject)
    && typeof subject.subject_code === "string"
    && typeof subject.subject_name === "string"
      ? [{
        subject_code: subject.subject_code.replaceAll(apiKey, "[redacted]"),
        subject_name: subject.subject_name.replaceAll(apiKey, "[redacted]"),
      }]
      : [],
  );
  return jsonResponse({ result: { subjects } }, 200);
}

export async function requestHubClassification(
  apiKey: string,
  payload: HubClassificationPayload,
  signal?: AbortSignal,
): Promise<Response> {
  if (!apiKey) return jsonResponse({ error: "Paper classification is not configured. Configure ZSCRIBE_CLASSIFIER_API_KEY or ZSCRIBE_HUB_API_KEY as a server secret." }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(`${HUB_URL}/api/public/v1/classify-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({
        subject: payload.subject,
        paperText: payload.paperText,
        markSchemeText: payload.markSchemeText,
        paperPdfName: payload.paperPdfName,
        ...(payload.sourceText !== undefined ? { sourceText: payload.sourceText } : {}),
      }),
      signal,
    });
  } catch (error) {
    console.error("[paper-practice-ai] Hub classification request failed", {
      uploadId: payload.uploadId,
      attemptId: payload.attemptId,
      name: error instanceof Error ? error.name : "unknown",
    });
    return jsonResponse({ error: "The Hub connection was interrupted. Any questions already received remain saved." }, 503);
  }

  if (!upstream.ok) {
    console.warn("[paper-practice-ai] Hub classification rejected", {
      uploadId: payload.uploadId,
      attemptId: payload.attemptId,
      status: upstream.status,
    });
    return jsonResponse({ error: friendlyHttpError(upstream.status) }, upstream.status);
  }

  if (!upstream.body || !/ndjson/i.test(upstream.headers.get("content-type") ?? "")) {
    return jsonResponse({ error: "The Hub returned an unexpected classification response. Your uploaded files are preserved." }, 502);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let finished = false;
  let terminalError = false;

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (finished) return;
      try {
        while (true) {
          const { done, value } = await reader.read();
          buffer += decoder.decode(value, { stream: !done });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.trim()) continue;
            let event: unknown;
            try {
              event = JSON.parse(line);
            } catch {
              terminalError = true;
              controller.enqueue(ndjsonEvent({ type: "error", friendly: "The Hub sent an unreadable classification event." }));
              continue;
            }
            if (!isRecord(event) || typeof event.type !== "string") continue;
            if (event.type === "error") {
              terminalError = true;
              const friendly = redactMessage(event.friendly, apiKey) || "The Hub could not classify this paper.";
              console.warn("[paper-practice-ai] Hub stream reported an error", {
                uploadId: payload.uploadId,
                attemptId: payload.attemptId,
                technical: redactMessage(event.technical, apiKey),
              });
              controller.enqueue(ndjsonEvent({ type: "error", friendly }));
            } else if (event.type === "log") {
              controller.enqueue(ndjsonEvent({
                type: "log",
                level: event.level,
                message: redactMessage(event.message, apiKey),
                at: event.at,
              }));
            } else if (event.type === "progress") {
              controller.enqueue(ndjsonEvent({
                type: "progress",
                pct: event.pct,
                message: redactMessage(event.message, apiKey),
                ...(typeof event.current === "string" ? { current: event.current } : {}),
                ...(typeof event.done === "number" ? { done: event.done } : {}),
                ...(typeof event.total === "number" ? { total: event.total } : {}),
              }));
            } else if (event.type === "question" && isRecord(event.question)) {
              controller.enqueue(ndjsonEvent(redactKeyFromPayload(event, apiKey)));
            } else if (event.type === "done") {
              controller.enqueue(ndjsonEvent(redactKeyFromPayload(event, apiKey)));
            }
          }

          if (done) {
            if (buffer.trim()) {
              try {
                const event: unknown = JSON.parse(buffer);
                if (isRecord(event) && event.type === "error") {
                  terminalError = true;
                  controller.enqueue(ndjsonEvent({
                    type: "error",
                    friendly: redactMessage(event.friendly, apiKey) || "The Hub could not classify this paper.",
                  }));
                } else if (isRecord(event) && (event.type === "question" || event.type === "done")) {
                  controller.enqueue(ndjsonEvent(redactKeyFromPayload(event, apiKey)));
                } else if (isRecord(event) && event.type === "log") {
                  controller.enqueue(ndjsonEvent({ ...event, message: redactMessage(event.message, apiKey) }));
                } else if (isRecord(event) && event.type === "progress") {
                  controller.enqueue(ndjsonEvent({ ...event, message: redactMessage(event.message, apiKey) }));
                }
              } catch {
                terminalError = true;
                controller.enqueue(ndjsonEvent({ type: "error", friendly: "The Hub sent an unreadable final classification event." }));
              }
            }
            finished = true;
            await reader.cancel().catch(() => undefined);
            controller.close();
            return;
          }
          if (lines.length > 0) return;
        }
      } catch (error) {
        finished = true;
        console.warn("[paper-practice-ai] Hub stream interrupted", {
          uploadId: payload.uploadId,
          attemptId: payload.attemptId,
          terminalError,
          name: error instanceof Error ? error.name : "unknown",
        });
        controller.enqueue(ndjsonEvent({
          type: "error",
          friendly: "The Hub connection was interrupted. Any questions already received remain saved.",
        }));
        controller.close();
      }
    },
    async cancel(reason) {
      finished = true;
      await reader.cancel(reason).catch(() => undefined);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
