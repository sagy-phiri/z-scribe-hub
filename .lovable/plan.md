## Scope

Five connected changes across routing, exam coverage, social features, and nav UX.

---

### 1. Landing page as the root route

Currently `/` renders `Index` (the dashboard) and `/landing` renders `Landing`. So `z-scribe.lovable.app` lands logged-out users on the dashboard, not the marketing page.

**Change**
- `/` → renders `Landing` for unauthenticated users, redirects to `/dashboard` (new) for authenticated users.
- `/dashboard` → new route for the existing `Index` page.
- All in-app links currently pointing to `/` (FloatingNav "Hub", post-login redirects, onboarding completion, etc.) get updated to `/dashboard`.

---

### 2. Social Proof system

Three sub-features sharing one foundation (anonymous handles, already chosen as the privacy default).

**a. School & national leaderboards (weekly)**
- New `leaderboard_entries` table: `user_id`, `handle`, `school_name`, `week_start`, `xp_earned`, `accuracy_pct`, `questions_answered`.
- Weekly window resets every Monday (computed in query, not stored).
- Two views in a new `/leaderboards` page: **My School** and **National**, toggle between **XP** and **Accuracy** ranking. Top 50 shown, current user's rank highlighted even if outside top 50.
- Data pulled from existing `answer_history` + `time_tracking` aggregated server-side via an edge function `weekly-leaderboard`.
- Privacy: anonymous handle is auto-generated on first leaderboard view (e.g. `NightOwl_404`), stored on `profiles.handle`. Editable in Settings.

**b. Study buddies**
- New tables: `buddy_invites` (`from_user`, `to_email`, `code`, `accepted_at`), `buddies` (`user_a`, `user_b`, `created_at`).
- Invite by shareable link `/buddy/:code` → recipient signs up/in → auto-pairs.
- New `/buddies` page: list of buddies showing handle, current streak, last-active, **Send nudge** button.
- Nudges = row in `buddy_nudges` (`from`, `to`, `message`, `sent_at`); shown as a notification toast on next dashboard load.

**c. Shareable progress cards**
- New component `ShareCard` rendered to a downloadable PNG via `html-to-image`.
- Triggered after every exam submission and every practice session ≥80%.
- Card shows: subject icon, score, topic name, Z-scribe wordmark, anonymous handle.
- "Share" button uses Web Share API on mobile (WhatsApp/TikTok appear natively), falls back to download + copy-link on desktop.

---

### 3. Exam Simulator: cover all subjects

Today the picker only lists Sesotho. Cause is a hardcoded subjects list in `ExamSimulator.tsx`.

**Change**
- Pull the subject list from `src/data/subjects.ts` (single source of truth — same as the rest of the app).
- Render every subject with its icon in the picker grid.
- `generate-exam-paper` edge function is already subject-agnostic (takes `subject_key`); just confirm the prompt template adapts per subject by name.

---

### 4. Animated, educational diagrams

The current summaries embed static text-only diagrams. Goal: visually clear, lightly animated, still genuinely educational (not decorative).

**Approach**
- Build a `<DiagramRenderer />` component that parses a structured diagram block (already coming from the AI in summaries) and renders one of three SVG-based templates:
  - **Cycle / process** (e.g. water cycle, mitosis stages) → animated arrows tracing each step.
  - **Labelled structure** (e.g. cell, plant, circuit) → labels fade in sequentially with a pulse on the part being described.
  - **Comparison / Venn / table** → smooth grow-in.
- Animations via `framer-motion`, looping subtly so they reinforce learning without being distracting (≤2s loops, pause on hover).
- Update `generate-summary` edge function prompt to emit a `diagram` JSON block alongside prose so the renderer has structured input. Backwards-compatible: fall back to current rendering if the block is missing.

---

### 5. Spiral floating menu

Replace the current vertical popover in `FloatingNav.tsx`.

**Behaviour**
- Tap menu button → 10 nav items burst out along a spiral (Archimedean: angle increases linearly, radius increases linearly) from the button.
- One layer only — all items at their final spiral position simultaneously.
- After landing, each item gently floats: small randomised orbit (±6 px, 3–5 s loop, staggered) so the cluster feels alive.
- Active route item glows. Hover/tap scales it up. Tapping outside or the X collapses them back into the button along the same spiral.
- Built with `framer-motion` `<motion.button>` per item, position computed from index.

---

## Technical section

**Files / artifacts**

Routing
- `src/App.tsx` — swap `/` and add `/dashboard`; add `/leaderboards`, `/buddies`, `/buddy/:code`.
- `src/hooks/useAuth.tsx` — post-login navigate to `/dashboard`.
- `src/pages/Onboarding.tsx`, `src/pages/Auth.tsx`, `src/components/FloatingNav.tsx` — update "Hub" target.

Database (one migration)
- `profiles.handle TEXT UNIQUE`
- `leaderboard_entries`, `buddy_invites`, `buddies`, `buddy_nudges` tables with RLS.
- All tables: users read their own + their buddies' rows; leaderboard reads are public to authenticated users (handle only, no full name).

Edge functions
- `weekly-leaderboard` — aggregates current week's XP + accuracy from `answer_history`, returns top 50 + current user rank.
- `generate-share-card-meta` (optional) — only if we want server-rendered OG images later. Not required for v1.

Frontend new files
- `src/pages/Leaderboards.tsx`
- `src/pages/Buddies.tsx`
- `src/pages/BuddyInvite.tsx` (handles `/buddy/:code`)
- `src/components/ShareCard.tsx`
- `src/components/DiagramRenderer.tsx` + 3 SVG templates in `src/components/diagrams/`
- `src/components/SpiralNav.tsx` (replaces popover inside `FloatingNav.tsx`)

Frontend edits
- `src/pages/ExamSimulator.tsx` — read subjects from `src/data/subjects.ts`.
- `src/components/SummaryModal.tsx` — render `<DiagramRenderer />` when AI returns a diagram block.
- `supabase/functions/generate-summary/index.ts` — extend prompt to emit structured diagram JSON.

Dependencies to add
- `html-to-image` (share cards)

**Out of scope for this round**
- Push notifications for nudges (in-app toast only).
- Server-rendered OG share images.
- Streak loss-aversion mechanics (was a separate proposed build).

---

## Build order

1. Routing swap (`/` → Landing, `/dashboard` → Index) — fastest win, unblocks marketing URL.
2. Exam simulator: all subjects.
3. Spiral menu.
4. Database migration + leaderboards page.
5. Buddies (invite flow + nudges).
6. Shareable progress cards.
7. Animated diagrams (biggest scope, ships last).
