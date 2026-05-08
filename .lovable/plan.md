
## Goal
Create a shareable public landing page for Z-scribe that communicates the vision, shows off features, and drives signups — something Rethabile can post on socials, share with schools, or pitch to investors.

## Route Strategy
- New route `/landing` rendering a new `Landing.tsx` page (public, no auth required).
- Keep `/` (Index) as the logged-in dashboard so existing users aren't disrupted.
- Add a small "View landing page" link in Settings for easy sharing, and have the landing page's CTAs route to `/auth` for signup.

## Page Sections (top → bottom)

1. **Hero**
   - Z-scribe wordmark + LGCSE badge
   - Headline: "The LGCSE study hub built around your why."
   - Sub: one-liner about turning motivation into mastery
   - Primary CTA: "Start studying free" → `/auth`
   - Secondary CTA: "See how it works" → scrolls to features
   - Animated background (reuse `AnimatedBackground`)

2. **Vision / Why Z-scribe**
   - Short narrative: every student deserves a fair shot; we anchor learning in your personal "why" (family, freedom, future).
   - 3 pillar cards: *Personal*, *Addictive in a good way*, *Built for LGCSE*

3. **Features grid** (icon + title + 1-line desc)
   - AI Chat tutor
   - Smart summaries with diagrams
   - Practice questions + instant feedback
   - Camera scanner for past papers
   - Full LGCSE syllabi library
   - Examiner reports
   - Personalized study timetable
   - Progress tracking

4. **How it works** — 3 steps: Sign up → Pick subjects & your "why" → Study with AI

5. **Social proof / credibility strip**
   - "Built by a Mosotho student, for Basotho students"
   - "BY RETHABILE PHIRI" attribution
   - Subject count, syllabi count pulled from `src/data/syllabi.ts` and `subjects.ts`

6. **Final CTA banner** — big "Join Z-scribe free" button → `/auth`

7. **Footer** — attribution, links to /auth, /landing

## Technical Details
- New file: `src/pages/Landing.tsx` (uses semantic tokens, framer-motion for entrance animations, no FloatingNav since it's public-facing).
- Add route in `src/App.tsx` above the catch-all.
- Update `index.html` SEO if user wants `/landing` to be the indexed page (optional — ask).
- Reuse existing components: `AnimatedBackground`, `Card`, `Button`.
- Mobile-first (current viewport is 384px wide) — single column stacking, large tap targets.
- All copy in the brand voice ("your why", "press on that point", LGCSE-specific).

## Out of Scope
- No new backend/edge functions.
- No changes to auth flow itself — landing just links to existing `/auth`.
- Not replacing `/` dashboard.

## Open Question
Do you want `/landing` to also become the **default page for logged-out visitors at `/`** (so `z-scribe.lovable.app` shows the marketing page instead of redirecting to auth)? That's the more standard "shareable link" setup. I'd recommend yes — let me know.
