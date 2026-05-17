# Z-Scribe Pilot-Ready Upgrade Plan

This is a large, multi-area upgrade. I'll ship it in phases so each phase is verifiable and the app stays usable between phases. Phases can be approved together or one-by-one.

## Phase 1 — Auth upgrades & friendly errors
- Add **Continue with Google** via Lovable Cloud managed Google OAuth (uses `lovable.auth.signInWithOAuth("google")`).
- Add **Remember me** checkbox on sign-in. When unchecked, switch the Supabase client to `sessionStorage` (cleared on tab close) by re-initializing the auth storage at sign-in time via `supabase.auth.setSession` + a local flag; default stays `localStorage` for "remember me".
- Map raw auth errors to friendly copy (wrong password, existing email, weak password, unverified email, Google failure).
- Sign-up success screen: full-page "Verify your email" with the email shown, step-by-step (inbox, spam, promotions), **Resend verification**, **Change email**, **I verified — Sign in** buttons.
- Sign-in page: helper text under password, **Need help signing in?** modal, **Forgot password** link, **Resend verification** action.
- New `/reset-password` route for the recovery flow.
- Mobile-first polish on Auth (safe-area padding so buttons aren't hidden by the browser bottom bar).

## Phase 2 — AI cost reduction system
- New table **`ai_cache`** (`cache_key`, `user_id` nullable, `prompt_type`, `input_hash`, `response jsonb`, `created_at`) with read-by-all + insert-by-edge-function policies; unique index on `(prompt_type, input_hash)`.
- New table **`ai_usage_daily`** (`user_id`, `usage_date`, `count`) for per-student daily AI limits (default 15/day, adjustable).
- Shared helper inside each edge function: `getOrSetCache(prompt_type, input, fn)` — check cache → return; otherwise call AI, store, return.
- Apply to: `generate-summary`, `generate-questions`, `generate-diagram`, `check-answer`, `ai-chat`, `generate-exam-paper`.
- When AI is unreachable or limit hit, edge functions return `{ fallback: true, message }` with HTTP 200; frontend shows: *"You've used today's AI help. You can still study summaries, practice questions, and review notes."*
- Replace any 402/credits errors at the UI layer with the friendly copy.

## Phase 3 — Stored summaries & practice questions (hardcoded-first)
- Extend `study_summaries` rows to include the structured fields: `title`, `short_explanation`, `key_definitions`, `must_know_points`, `exam_tips`, `common_mistakes`, `revision_checklist` (stored as JSON in a new `content` jsonb column; keep legacy `summary` for back-compat).
- `SummaryModal` flow: **load from `study_summaries` first** → if missing, only call AI when user taps **"Generate with AI"**. After generation, write back into `study_summaries` so it becomes hardcoded for everyone.
- Seed Biology Grade-11 priority subtopics (Enzymes, Movement in/out of cells, Animal/Plant nutrition, Transport in plants/humans, Respiration, Ecology) with original Z-Scribe summaries (~7 sections each). Add Mathematics core topics next.
- Extend `practice_questions` with: `model_answer`, `marking_points text[]`, `explanation`, `common_mistake`, `exam_skill_tested`. Seed ~100 original questions across the priority Biology topics + Math basics.
- `PracticeModal`: show stored marking points immediately on submit; only call `check-answer` (AI) for nuanced feedback, and **cache the AI feedback** keyed by `(question_id, normalized_answer_hash)`.
- Empty/fallback state component used by Subjects, Summaries, Progress, Practice when nothing is available yet.

## Phase 4 — Pilot dashboard (T'sakholo High School)
- New **/pilot** route (visible only to users with `school_name = "T'sakholo High School"` or a `pilot_mode` flag on profile).
- Aggregations via a new SECURITY DEFINER function `get_pilot_stats(school text)` returning: active students (last 7d), total questions attempted, average accuracy, weakest topics (lowest accuracy), most-improved topics (week-over-week delta), daily activity counts.
- "Export pilot report" button → client-side CSV download of the same stats.

## Phase 5 — Landing page rewrite + Auth copy
- Rewrite `src/pages/Landing.tsx` with the new structure: hero → founder story (Rethabile's research-to-Z-Scribe journey card) → The Z-Scribe Method (4 steps) → rewritten feature cards → pilot/trust section → sign-up help (6 step cards + warning) → final CTA.
- Keep `BY RETHABILE PHIRI` **only** on the landing page footer; remove the byline from Auth, Index, anywhere else it appears.
- Replace "past paper scans" copy with "question scanner" wording in Landing + Scanner page.

## Phase 6 — Branding, metadata, domain prep
- Update `index.html`: title "Z-Scribe Study Hub — LGCSE topic-by-topic mastery", meta description, canonical to `https://z-scribe.lovable.app`, OG tags, favicon hook (use existing if present), JSON-LD Organization.
- Hide Lovable badge (Pro plan — uses `publish_settings--set_badge_visibility`).
- Daily-rotating theme stays on by default; add a **"Lock daily theme"** toggle in Settings that pins the current palette.

## Phase 7 — Polish
- Dashboard: **Today's Mission** card + **Continue where you left off** button (reads last `student_progress.last_studied_at`).
- Bottom safe-area padding utility added to layout.
- Loading screens kept (FactLoadingScreen).
- Replace raw error toasts globally with friendly copy.

---

## Technical notes
- DB migrations: `ai_cache`, `ai_usage_daily`, alter `study_summaries` add `content jsonb`, alter `practice_questions` add answer/marking columns, alter `profiles` add `pilot_mode boolean`, `theme_locked boolean`, `locked_theme text`. RLS: cache readable by all auth, usage per-user.
- Edge functions get a shared `_shared/cache.ts` helper (inline since `_shared` doesn't inherit deno.json — use `npm:` specifiers).
- Google OAuth: call `supabase--configure_social_auth providers:["google"]` and use `lovable.auth.signInWithOAuth` (new integrations folder auto-generated).
- Remember-me: implement by storing a `zscribe_remember` flag; on app load, if false, copy session from localStorage to sessionStorage and clear localStorage so the session dies with the tab.
- Seeded summaries/questions inserted via `supabase--insert` after the schema migration is approved.

---

## What I need from you
This is ~6–8 hours of work across 25+ files. **Two questions before I start:**

1. **Phase order** — ship all 7 phases in one go, or start with Phases 1+2+5 (auth, cost-reduction, landing) so you have a pilot-presentable build fastest?
2. **Seed scope** — for the initial hardcoded content, is the Biology Grade-11 priority list (8 topics, ~7 subtopics each = ~50 summaries + ~100 questions) the right starting batch? Math + remaining Biology can be seeded in a follow-up.
