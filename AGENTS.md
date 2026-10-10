# Project architecture rules

- Render all learner-facing generated text through `StudentText`; one formatter prevents inconsistent maths and science notation.
- Use `src/data/subjects.ts` as the canonical frontend subject catalogue; admin coverage tools must not maintain a smaller hardcoded list.
- Autonomous summary jobs retry incomplete AI output at most three times and report terminal failures separately from successful completion.- Passkeys go through the single `passkey` edge function (WebAuthn via simplewebauthn), which finishes sign-in with a single-use magic-link token so sessions stay standard Supabase sessions.
- Passkey enrolment is enforced app-wide by `PasskeyGate` (redirects to /setup-passkey when the current site has no passkey) and caps device sessions at 30 days; keep auth/recovery routes in its open list.
- Missing question figures are drawn once by `generate-diagram` figure mode (prompt built server-side from the stored question) and saved back onto the question row.
