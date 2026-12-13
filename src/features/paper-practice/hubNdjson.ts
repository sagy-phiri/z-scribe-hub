export interface HubStreamEvent {
  type: string;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function readHubNdjson(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: HubStreamEvent) => void | Promise<void>,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processLine = async (line: string) => {
    if (!line.trim()) return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error("The Hub sent an invalid classification stream record.");
    }
    if (!isRecord(value) || typeof value.type !== "string") {
      throw new Error("The Hub sent a classification record in an unsupported format.");
    }
    await onEvent(value as HubStreamEvent);
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) await processLine(line);
      if (done) break;
    }
    buffer += decoder.decode();
    await processLine(buffer);
  } finally {
    reader.releaseLock();
  }
}
