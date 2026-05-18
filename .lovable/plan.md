## Goal

Make Z-Scribe fully usable even when AI is unavailable. Introduce a three-mode AI system (Full / Limited / No-AI), database-first content serving, non-AI marking, provider health tracking, global budget protection, an admin safety dashboard, and friendly student-facing messaging — all routed through `zscribe-ai-router`.

## Scope at a glance

```text
[ Client UI ]  →  useAiMode() hook  →  zscribe-ai-router (single gateway)
                                          │
                                          ├─ DB-first lookup (zscribe_summaries, zscribe_questions, ai_cache)
                                          ├─ Quota check (global + per-user, ai_settings + ai_usage_daily)
                                          ├─ Provider health (ai_provider_status: cooldown after 3 fails / 30 min)
                                          ├─ Provider chain (existing ai-providers.ts)
                                          └─ Cache write-through (ai_cache + zscribe_summaries/questions)
```

## Database changes (single migration)

1. `ai_settings` — add columns:
  - `ai_mode text default 'full' check in ('full','limited','no_ai')`
  - `daily_global_ai_calls_limit int default 100`
  - `daily_global_ai_budget numeric default 5.00`
  - `auto_summary_generation_enabled bool default true`
  - `auto_question_generation_enabled bool default false`
  - `free_daily_image_limit int default 0`
2. `ai_provider_status` — add `cooldown_until timestamptz`, `consecutive_failures int default 0`, `rate_limited bool`, `balance_issue bool`.
3. `ai_usage_daily` — allow service-role insert/update (currently read-only); add unique `(user_id, usage_date)`.
4. New view `ai_usage_today_global` (sum of calls today) used by router.
5. RPC `compute_ai_mode()` returns `'full' | 'limited' | 'no_ai'` from settings + live usage + provider health (override wins).
6. RPC `consume_ai_quota(p_user_id, p_task_type)` atomically checks per-user + global limits and increments; returns `{allowed, reason, remaining}`.
7. `zscribe_questions` — add `accepted_keywords jsonb default '[]'` if missing (already present — verified), ensure `status='approved'` index.

## Edge functions

- `**zscribe-ai-router**` becomes the only AI entrypoint. New request shape:
`{ task: 'summary'|'questions'|'chat'|'mark'|'scan'|'explain', subject?, topic?, subtopic?, questionId?, payload }`.
Pipeline:
  1. Load `ai_settings`, compute mode (or honor manual override).
  2. DB-first: `summary` → `zscribe_summaries`; `questions` → `zscribe_questions` approved; `mark` → never calls AI unless mode=full and quota remains.
  3. `ai_cache` lookup by `cache_key = sha256(task|subject|topic|subtopic|questionId|inputHash)`.
  4. Quota check via `consume_ai_quota`. If denied → return `{mode:'no_ai', fallback:<data>}`.
  5. Provider health filter (skip providers in cooldown).
  6. `callWithFallback`; on success persist to `ai_cache` and (for summaries/questions) to canonical table as `needs_review`.
  7. On every provider failure update `ai_provider_status` (increment fails, set cooldown if ≥3).
  8. Always return `{ mode, source: 'db'|'cache'|'ai'|'fallback', data, remaining }`. Never leak raw provider errors.
- `**mark-answer**` (new, no-AI): given `questionId` + student answer, returns keyword-match score, matched points, missing points, model answer, common mistakes from `zscribe_questions` / `practice_questions`.
- Existing `generate-summary`, `generate-questions`, `ai-chat`, `analyze-notes`, `check-answer`, `scan-question` become thin wrappers that delegate to `zscribe-ai-router` (or are deprecated — wrappers keep back-compat without code refactor sprawl).

## Frontend

- New `src/hooks/useAiMode.tsx` — subscribes to `ai_settings` row 1 and exposes `{ mode, isFull, isLimited, isNoAi, remaining }`. Realtime via supabase channel.
- New `src/lib/aiClient.ts` — single typed wrapper around `supabase.functions.invoke('zscribe-ai-router', ...)` returning `{ mode, source, data }`. All pages migrate to this.
- New `src/components/AiStatusBanner.tsx` — sticky banner shown when mode≠full with the canonical message.
- New `src/components/SummaryFallback.tsx` — title + "being prepared" + 3 buttons (Practice / Related questions / Back).
- Update consumers:
  - `Subjects.tsx` / `SummaryModal.tsx` → use aiClient summary task; show fallback if `source==='fallback'`.
  - `PracticeModal.tsx` → DB-first questions; hide "Generate" button unless admin + full mode; use `mark-answer` first, then optional AI feedback.
  - `Chat.tsx`, `Scanner.tsx`, `ExamSimulator.tsx`, `ActiveNotes.tsx` → hide/disable AI controls per `useAiMode`. Scanner disabled in limited+no_ai.
- Friendly toast/error mapper in `aiClient.ts` — swallow 402/429/5xx and surface the canonical messages.

## Admin dashboard

Extend `src/pages/AdminAI.tsx`:

- Current mode + manual override buttons (Full / Limited / No-AI / Disable scanner / Kill switch).
- Today's stats: total calls, remaining global budget, per-provider counts, failed providers with cooldown, cache hit rate, DB-served counts (summaries + questions), estimated calls avoided.
- Toggles bound to `ai_settings` columns above.

## Cleanup of direct AI calls

Scan and migrate: any `fetch('https://...gemini')`, OCR.space, OpenRouter, direct Lovable AI calls in edge functions or client → route through `zscribe-ai-router`. Targets to audit: `scan-question`, `generate-diagram`, `generate-exam-paper`, `grade-exam`, `analyze-notes`, `cache-summary`, `batch-generate-summaries`, client pages.

## Out of scope (intentionally)

- Rebuilding existing summaries/questions data — fallback templates cover empty cases until admin generates content.
- Visual redesign — banner + small UI affordances only; no new design system tokens.

## Risk / verification

- After migration, hit `zscribe-ai-router` with each task in each mode (Full forced, Limited forced, No-AI forced) and confirm: no provider call in No-AI, cache hit returns instantly, quota denial returns fallback.
- Confirm student-facing screens show fallback content and no raw errors when `ai_enabled=false`.

## Delivery order

1. Migration (schema + RPCs).
2. `zscribe-ai-router` rewrite + `mark-answer` function.
3. `aiClient.ts` + `useAiMode` + `AiStatusBanner` + `SummaryFallback`.
4. Migrate `SummaryModal`, `PracticeModal`, `Chat`, `Scanner`, `ExamSimulator`, `ActiveNotes` to the client.
5. Admin dashboard expansion.
6. Sweep direct-AI calls in edge functions; wrap legacy functions as router delegators.
7. Manual three-mode smoke test.
8. And since AI is now available, go back to the summaries that were being created by the Lovable AI that had images but now the summaries now cover content points in the ECoL syllabi of the subtopic clicked:
  So Students clicked a subtopic then the AI being used creates a summary like I mentioned and then stores in the summary cache and stored summaries so that nest time another student clicks that summary it just loads from the summary cache and or stored summaries like it doesn't load for a long time since the summary won't be AI generated rather cached together with its diagrams because the current summaries have diagrams part that is always empty 