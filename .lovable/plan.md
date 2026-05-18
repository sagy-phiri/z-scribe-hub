# Z-Scribe AI Router & Permanent Content Caching

## Goal
Centralize all AI calls through one edge function (`zscribe-ai-router`) that checks the database first, then a cache, then tries your own provider keys in priority order, and only falls back to Lovable AI as last resort. Permanently store every generated summary/question so the same content is never regenerated.

## Phase 1 — Database (single migration)

New tables:
- **`zscribe_summaries`** — id, subject, topic, subtopic, title, short_summary, key_definitions jsonb, must_know_points jsonb, exam_tips jsonb, common_mistakes jsonb, quick_revision_checklist jsonb, syllabus_alignment_notes, generated_by_provider, generated_by_model, status (`draft|approved|needs_review`), timestamps. Unique on (subject, topic, subtopic).
- **`zscribe_questions`** — id, subject, topic, subtopic, difficulty, question_type, marks, question_text, model_answer, marking_points jsonb, accepted_keywords jsonb, explanation, common_mistakes jsonb, exam_skill_tested, generated_by_provider, generated_by_model, status, timestamps.
- **`ai_cache_v2`** (new, complements existing `ai_cache`) — id, cache_key (unique), task_type, subject, topic, subtopic, input_hash, provider, model, response jsonb, created_at.
- **`ai_usage`** — id, user_id, task_type, provider, model, subject, topic, subtopic, estimated_tokens, estimated_cost, created_at.
- **`ai_settings`** — single-row config table with `ai_enabled`, `lovable_ai_fallback_enabled`, `default_provider_priority` jsonb, daily limits (free/teacher/admin), feature toggles, timestamps. Seeded with defaults you specified.
- **`ai_provider_status`** — id, provider (unique), enabled bool, last_error, last_failure_at, success_count, failure_count. Used by router + admin UI.

RLS:
- `zscribe_summaries`: anyone reads `approved` + `ai_generated/needs_review`; only admin writes/updates status.
- `zscribe_questions`: students read only `approved`; admin reads all and writes.
- `ai_cache_v2`: service-role only.
- `ai_usage`: users read own; service-role writes.
- `ai_settings` & `ai_provider_status`: anyone reads; admin updates.

## Phase 2 — Required secrets

Request via secrets tool (only those not already set): `GEMINI_API_KEY`, `QWEN_API_KEY`, `OCR_SPACE_API_KEY`. Already present: GROQ, OPENROUTER, MISTRAL, DEEPSEEK, TOGETHER, FIREWORKS, CEREBRAS, HUGGINGFACE, LOVABLE.

(Note: you have `Gemini_API_Key` and `HUGGINGFACE_API_KEYHUGGINGFACE_API_KEY` — router will read both casings; recommend re-adding with clean names.)

## Phase 3 — `zscribe-ai-router` edge function

Single function handling `task_type`: `summary | question | explanation | hint | marking_feedback | chat`.

Flow per request:
1. Authenticate user; load `ai_settings`.
2. **DB-first** (for `summary`/`question`): look up by subject+topic+subtopic; return immediately if found.
3. **Cache check**: hash input → look up `ai_cache_v2`; return if hit.
4. **Quota check**: count today's `ai_usage` rows for user vs role limit.
5. **Provider loop** in priority order from `ai_settings.default_provider_priority`:
   - Skip providers disabled in `ai_provider_status` or missing key.
   - Per-provider adapter normalizes to OpenAI chat-completions shape.
   - Order: Groq → Gemini → OpenRouter → Mistral → DeepSeek → Qwen → Together → Fireworks → Cerebras → HuggingFace → Lovable.
   - On success: record success, break.
   - On 429/5xx/network error: record failure in `ai_provider_status`, try next.
6. Persist: insert structured row in `zscribe_summaries`/`zscribe_questions` (status `needs_review` for questions, `ai_generated`/`needs_review` for summaries), upsert `ai_cache_v2`, insert `ai_usage`.
7. Return content to client. If everything fails → friendly fallback string.

Each provider adapter lives in the same file as a small function `callGroq(messages)`, `callGemini(...)`, etc. Strict-JSON output enforced via response_format/tool calls where supported, otherwise parsed defensively.

## Phase 4 — OCR-first scanner

Update `scan-question` edge function:
1. Call OCR.space with image → extract text.
2. Return extracted text to client for student to edit.
3. Client posts edited text to `zscribe-ai-router` with `task_type=explanation`.
4. Vision AI only if `ai_settings.vision_ai_enabled` and OCR returns nothing.

## Phase 5 — Refactor existing callers

- `generate-summary`: thin wrapper that calls `zscribe-ai-router` (or delete and update `Subjects.tsx` to invoke router directly).
- `generate-questions`: same treatment.
- Frontend `Subjects.tsx`/`PracticeModal.tsx` paths unchanged in API surface — still call `supabase.functions.invoke('generate-summary', ...)` etc. but those now route through `zscribe-ai-router`.

## Phase 6 — Admin AI dashboard

New page `/admin/ai` (admin-only):
- Toggle global AI / Lovable fallback / per-provider enable.
- Drag-reorder provider priority (writes to `ai_settings.default_provider_priority`).
- Daily limits sliders.
- Tabs: **Summaries** / **Questions** with status filters and Approve/Edit/Reject/Regenerate buttons.
- Stats panel: usage per provider (last 7/30 days), cache-hit rate, AI-avoided count (DB hits), failure counts.

Add nav link in admin area.

## Phase 7 — Student UX polish

- Summaries display "AI-generated Z-Scribe summary. Pending final review." badge when status ≠ approved.
- Students only see approved questions in practice.
- Friendly fallback toast when router returns the unavailable message.

## Technical notes

- All provider adapters use `fetch` with 25s timeout and one retry on transient errors.
- Hashing: SHA-256 of `${task}|${subject}|${topic}|${subtopic}|${normalizedInput}`.
- Daily quota: `count(*) from ai_usage where user_id=? and created_at::date = current_date`.
- Provider health tracked so a recently-failed provider is deprioritized for N minutes.
- `ai_settings` exposed via a read-only RPC for the client (so the router toggles don't need a round-trip).

## Out of scope (this build)
- Backfilling existing summaries into `zscribe_summaries` structured format (existing `study_summaries` table stays intact; new content goes to new table going forward — the router checks both).
- Cost estimation accuracy beyond a coarse token estimate.

## Order of execution
1. Migration (Phase 1) — wait for your approval.
2. Request missing secrets (Phase 2).
3. Build router + adapters (Phase 3).
4. Refactor scanner + existing callers (Phase 4–5).
5. Build admin page (Phase 6).
6. Student-side badges (Phase 7).

Approve and I'll start with the migration.
