import { describe, expect, it } from "vitest";
import { readHubNdjson } from "./hubNdjson";

function streamChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe("Hub NDJSON stream reader", () => {
  it("parses several records in a chunk and records split across chunks", async () => {
    const records: unknown[] = [];
    await readHubNdjson(streamChunks([
      '{"type":"log","message":"ready"}\n{"type":"progress","pct":',
      '42,"message":"working"}\n',
      '{"type":"question","question":{"question_id":"q1"}}\n',
    ]), event => { records.push(event); });
    expect(records).toEqual([
      { type: "log", message: "ready" },
      { type: "progress", pct: 42, message: "working" },
      { type: "question", question: { question_id: "q1" } },
    ]);
  });

  it("flushes a final record without a trailing newline", async () => {
    const records: unknown[] = [];
    await readHubNdjson(streamChunks(['{"type":"done","total":0}']), event => { records.push(event); });
    expect(records).toEqual([{ type: "done", total: 0 }]);
  });

  it("waits for asynchronous incremental persistence callbacks", async () => {
    const records: string[] = [];
    await readHubNdjson(streamChunks(['{"type":"question","question":{}}\n{"type":"done"}']), async event => {
      await Promise.resolve();
      records.push(event.type);
    });
    expect(records).toEqual(["question", "done"]);
  });
});
