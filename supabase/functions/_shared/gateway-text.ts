import type {} from "./ai-gateway/models.d.ts";
import { streamChatCompletion, type GeminiChatMessage } from "npm:@lovable.dev/ai-gateway";

export const GATEWAY_TEXT_MODEL = "google/gemini-3.1-flash-lite";

export async function gatewayText(messages: { role: string; content: string; images?: string[] }[], maxTokens = 2200) {
  const stream = await streamChatCompletion({
    model: GATEWAY_TEXT_MODEL,
    messages: messages.flatMap((message): GeminiChatMessage[] => {
      if (message.role === "system") return [{ role: "system", content: message.content }];
      if (message.role === "assistant") return [{ role: "assistant", content: message.content }];
      if (message.role !== "user") return [];
      return [{ role: "user", content: message.images?.length ? [
        { type: "text", text: message.content },
        ...message.images.map(image => ({ type: "image_url" as const, image_url: { url: image.startsWith("data:") ? image : `data:image/jpeg;base64,${image}` } })),
      ] : message.content }];
    }),
    max_tokens: maxTokens,
  });
  let text = "";
  for await (const event of stream) {
    if ("choices" in event) {
      for (const choice of event.choices) {
        if (choice.delta.refusal || choice.finish_reason === "content_filter") throw new Error("The model declined this request.");
        text += choice.delta.content ?? "";
      }
    }
  }
  if (!text.trim()) throw new Error("Lovable AI returned no text.");
  return { text, model: GATEWAY_TEXT_MODEL, httpStatus: 200 };
}