# Project architecture rules
- Questions Studio uses the shared studio selector/action/preview layout with a compact Autopilot; coverage, activity and legacy editing live in dialogs. The assessment engine stays a labelled read-only audit path while retaining legacy authoring mutations. Explicit generation scope uses `generation_target_subject`, never display/current-subject fields. Official catalogue codes remain separate from unmapped ingested objective coverage so board completeness is not inferred.
- Exam Studio stores versioned authoring evidence in the existing `exam_skill_tested` text field, retaining legacy text inside the packet; library subject/topic/subtopic and existing publish flows remain unchanged. QA uses mathjs on explicitly supplied bounded expressions and never represents partial checks as full-question verification.
- Autonomous assessment targets count individual question parts against active objective coverage targets; queue claims are atomic and background scope is independent of admin display filters.
- Examiner views use a shared live-refresh hook with debounced change events and visibility-aware polling so coverage works without realtime publication support.

- Render all learner-facing generated text through `StudentText`; one formatter prevents inconsistent maths and science notation.
- Use `src/data/subjects.ts` as the canonical frontend subject catalogue; admin coverage tools must not maintain a smaller hardcoded list.
- Autonomous summary jobs retry incomplete AI output at most three times and report terminal failures separately from successful completion.- Passkeys go through the single `passkey` edge function (WebAuthn via simplewebauthn), which finishes sign-in with a single-use magic-link token so sessions stay standard Supabase sessions.
- Passkey enrolment is optional: `PasskeyGate` offers setup after sign-in and honors a per-account skip choice, while capping device sessions at 30 days; keep auth/recovery routes in its open list.
- Missing question figures are drawn once by `generate-diagram` figure mode (prompt built server-side from the stored question) and saved back onto the question row.
- Cloudflare diagram prompts use the function-local pure prompt builder so physical-subject extraction and label-safe length limits can be tested without calling an image provider.
- Autonomous video coverage preserves exact syllabus subject keys in its function-local helper so Physics and Chemistry libraries stay independent and testable.
- Video discovery uses tested source and placement helpers, accurate post-search remaining counts, and per-run attempted placements to prevent empty-result starvation; the manager pages database reads and bounds verification requests so large libraries remain usable.
- The public landing demo is marked by `mark-assessment` demo mode: fixed server-side question, AI-only (no keyword fallback), hashed-IP rate limit, answers never stored.
