import { afterEach, describe, expect, it, vi } from "vitest";
import { requestHubClassification, requestHubSyllabi } from "../../../supabase/functions/paper-practice-ai/hub-api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Study Hub server transport", () => {
  it("sends the exact classification fields with the server-only key and does not return it", async () => {
    const secret = "realistic-test-only-secret";
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response('{"type":"done","total":0}\n', {
        status: 200,
        headers: { "content-type": "application/x-ndjson" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = await requestHubClassification(secret, {
      uploadId: "upload-id",
      attemptId: "attempt-id",
      subject: "0180",
      paperText: "Question text",
      markSchemeText: "Marking text",
      paperPdfName: "Paper 1.pdf",
      sourceText: "Reading passage",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://zscribe-s.lovable.app/api/public/v1/classify-stream");
    expect(new Headers(init?.headers).get("x-api-key")).toBe(secret);
    expect(JSON.parse(String(init?.body))).toEqual({
      subject: "0180",
      paperText: "Question text",
      markSchemeText: "Marking text",
      paperPdfName: "Paper 1.pdf",
      sourceText: "Reading passage",
    });
    const body = await response.text();
    expect(body).toContain('"type":"done"');
    expect(body).not.toContain(secret);
  });

  it("returns a safe error for a rejected key without exposing response diagnostics", async () => {
    const secret = "realistic-test-only-secret";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`rejected ${secret}`, { status: 401 })));
    const response = await requestHubSyllabi(secret);
    expect(response.status).toBe(401);
    const body = await response.text();
    expect(body).toContain("integration key");
    expect(body).not.toContain(secret);
  });

  it("redacts the server key if it appears inside a returned question", async () => {
    const secret = "realistic-test-only-secret";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      `${JSON.stringify({ type: "question", question: { question_id: "q1", question_text: secret } })}\n`,
      { status: 200, headers: { "content-type": "application/x-ndjson" } },
    )));
    const response = await requestHubClassification(secret, {
      uploadId: "upload-id",
      attemptId: "attempt-id",
      subject: "0180",
      paperText: "Question text",
      markSchemeText: "Marking text",
      paperPdfName: "Paper 1.pdf",
    });
    const body = await response.text();
    expect(body).toContain("[redacted]");
    expect(body).not.toContain(secret);
  });

  it("omits sourceText when there is no source booklet", async () => {
    const fetchMock = vi.fn(async () => new Response('{"type":"done","total":0}\n', {
      status: 200,
      headers: { "content-type": "application/x-ndjson" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await requestHubClassification("server-only-key", {
      uploadId: "upload-id",
      attemptId: "attempt-id",
      subject: "0180",
      paperText: "Question text",
      markSchemeText: "Marking text",
      paperPdfName: "Paper 1.pdf",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      subject: "0180",
      paperText: "Question text",
      markSchemeText: "Marking text",
      paperPdfName: "Paper 1.pdf",
    });
  });

  it("reports missing configuration without contacting the Hub", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await requestHubSyllabi("");
    expect(response.status).toBe(503);
    expect(await response.text()).toContain("ZSCRIBE_CLASSIFIER_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns supported subject codes and names without other Hub payload fields", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      subjects: [{
        subject_code: "0180",
        subject_name: "Biology",
        internal_metadata: "not needed by the app",
      }],
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const response = await requestHubSyllabi("server-only-key");
    expect(await response.json()).toEqual({
      result: { subjects: [{ subject_code: "0180", subject_name: "Biology" }] },
    });
  });
});
