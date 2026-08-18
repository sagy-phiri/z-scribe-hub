# Z-Scribe AI Service Layer

A single, provider-agnostic AI boundary. The frontend never talks to a model
directly — it calls one backend endpoint, and the backend decides which provider
runs the request.

```
UI  ──►  src/lib/ai.ts  ──►  edge function `ai`  ──►  AIProvider  ──►  model
                                                     ├── OllamaProvider (local/self-hosted)
                                                     └── CloudChainProvider (existing multi-provider chain)
```

## Files

| File | Purpose |
| --- | --- |
| `supabase/functions/_shared/ai/provider.ts` | `AIProvider` interface, `AiError`, input sanitizing, timeouts |
| `supabase/functions/_shared/ai/ollama.ts` | Local Ollama implementation (`/api/chat`, `/api/tags`) |
| `supabase/functions/_shared/ai/cloud.ts` | Adapter over the existing cloud provider fallback chain |
| `supabase/functions/_shared/ai/registry.ts` | Chooses the provider from `AI_PROVIDER` |
| `supabase/functions/ai/index.ts` | HTTP entry point (`chat`, `generate`, `health`) |
| `src/lib/ai.ts` | Frontend client: `aiChat`, `aiGenerate`, `aiHealth` |

## Interface

```ts
interface AIProvider {
  name: string;
  chat(messages: AiMessage[], options?: AiChatOptions): Promise<AiChatResult>;
  generate(prompt: string, options?: AiChatOptions): Promise<AiChatResult>;
  getModel(): string;
  healthCheck(): Promise<AiHealthResult>;
}
```

## Configuration (backend secrets only)

| Variable | Default | Meaning |
| --- | --- | --- |
| `AI_PROVIDER` | `cloud` | `ollama` or `cloud` |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11435` | Ollama server base URL |
| `OLLAMA_MODEL` | `llama3.2:latest` | Default model |
| `OLLAMA_ALLOWED_MODELS` | value of `OLLAMA_MODEL` | Comma-separated model allowlist clients may request |

Nothing here is ever read from the request body, and no key or URL is exposed to
the browser.

> Note: a `127.0.0.1` Ollama URL only resolves from a machine running Ollama
> locally. Hosted edge functions need a publicly reachable URL (tunnel or
> self-hosted runtime); otherwise keep `AI_PROVIDER=cloud` in production.

## API

`POST /functions/v1/ai` (requires a signed-in Supabase session)

```jsonc
// chat
{ "action": "chat", "messages": [{ "role": "user", "content": "Explain osmosis" }], "temperature": 0.7 }
// generate
{ "action": "generate", "prompt": "Explain osmosis" }
// health
{ "action": "health" }
```

Success:

```json
{ "success": true, "data": { "content": "...", "provider": "ollama", "model": "llama3.2:latest" } }
```

Failure (never leaks internals):

```json
{ "success": false, "error": { "code": "AI_MODEL_NOT_FOUND", "message": "The model \"...\" is not installed on the AI server." } }
```

Error codes: `AI_BAD_REQUEST`, `AI_UNAUTHORIZED`, `AI_PROVIDER_UNAVAILABLE`,
`AI_MODEL_NOT_FOUND`, `AI_TIMEOUT`, `AI_EMPTY_RESPONSE`, `AI_RATE_LIMITED`,
`AI_NOT_CONFIGURED`, `AI_PROVIDER_ERROR`.

## Frontend usage

```ts
import { aiChat } from "@/lib/ai";

const result = await aiChat([{ role: "user", content: input }]);
if (result.ok) setReply(result.content);
else toast.error(result.message);
```

`aiChat` never throws — always branch on `result.ok`.

## Adding a provider

1. Implement `AIProvider` in `supabase/functions/_shared/ai/<name>.ts`.
2. Register it in `registry.ts` under a new id.
3. Set `AI_PROVIDER=<name>`. No frontend change required.

## Existing features

Feature functions (`ai-chat`, `generate-summary`, `check-answer`, …) still use
`_shared/ai-providers.ts`. They can be migrated to the `ai` endpoint one at a
time; `CloudChainProvider` keeps behaviour identical when they do.
