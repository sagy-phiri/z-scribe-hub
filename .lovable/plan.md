

# Adaptive Learning System + Expanded Video Library

## Overview
This upgrade adds two major features: (1) a massively expanded video library with all Cognito and IGCSE Study Buddy videos embedded by subject, and (2) a full adaptive learning system with learning style selection, personalized content delivery, text-to-speech, an active notes system with AI feedback, and smart behavioral adaptation.

---

## Part 1: Expanded Video Library

### What changes
- Replace the current 24 hardcoded videos in `src/pages/Videos.tsx` with a comprehensive catalog of ~150+ videos from **Cognito** and **IGCSE Study Buddy** channels, organized by subject and topic
- Add videos for every subject in `src/data/subjects.ts`: Biology (0610), Chemistry (0620), Physics (0625), Mathematics, Geography, History, English, Business Studies, Economics, and more
- Videos will include real YouTube IDs from these two channels, mapped to matching LGCSE topics
- Add a "channel" filter tab so students can browse by Cognito vs IGCSE Study Buddy

### Technical approach
- Create `src/data/videos.ts` as a dedicated data file with all video entries
- Each entry includes: `youtubeId`, `title`, `channel`, `subject`, `topic` (mapped to subjects.ts topic IDs)
- Update `Videos.tsx` to import from the new data file and add topic-level grouping

---

## Part 2: Learning Style System

### Database changes (1 migration)
- Add `learning_style` column to `profiles` table (`text`, default `'mixed'`, values: `visual`, `auditory`, `reading`, `mixed`)
- Create `student_notes` table: `id`, `user_id`, `subject_key`, `topic_id`, `subtopic`, `note_text`, `ai_feedback`, `improved_notes`, `missing_concepts`, `created_at`, `updated_at`
- RLS policies on `student_notes` so users can only CRUD their own notes

### Onboarding update (`src/pages/Onboarding.tsx`)
- After subject selection, add a second step: "How do you prefer to learn?"
- Four visual cards: Visual, Auditory, Reading/Writing, Mixed — each with icon and description
- Save selection to `profiles.learning_style`

### Profile hook update (`src/hooks/useProfile.tsx`)
- Add `learning_style` field to the Profile interface
- Expose it from the hook

### Learning style settings
- Add a settings section (accessible from Layout header or a new `/settings` page) where students can change their learning style anytime

---

## Part 3: Personalized Content Delivery

### Summary Modal adaptation (`src/components/SummaryModal.tsx`)
- Accept `learningStyle` prop from `useProfile`
- **Visual mode**: Emphasize diagrams, show embedded topic video at top, use more visual cards and icons, larger text
- **Auditory mode**: Add a "Listen to Explanation" button (text-to-speech via edge function), show audio player controls with speed adjustment
- **Reading mode**: Show detailed text-heavy layout, highlight key objectives, add "Take Notes" prompt
- **Mixed mode**: Show all elements (current behavior plus video + audio button)

### Text-to-Speech edge function
- Create `supabase/functions/tts-summary/index.ts` that uses Lovable AI to generate a spoken-friendly version of the summary text, then returns it
- On the client, use the browser's built-in `SpeechSynthesis` API (`window.speechSynthesis`) for TTS — no external API key needed
- Add playback speed controls (0.75x, 1x, 1.25x, 1.5x)

---

## Part 4: Active Notes System

### New component: `src/components/ActiveNotes.tsx`
- Text area where students write notes in their own words after reading a summary
- "Analyze My Notes" button that sends notes + the subtopic context to an edge function
- AI returns: missing concepts, misunderstandings detected, improvement suggestions, and an improved version
- Side-by-side display: student notes on left, AI-improved notes on right
- Save notes to `student_notes` table

### Edge function: `supabase/functions/analyze-notes/index.ts`
- Receives: `{ notes, subject, topic, subtopic }`
- Uses Lovable AI (Gemini) to analyze against the subtopic curriculum
- Returns: `{ missingConcepts[], misunderstandings[], suggestions[], improvedNotes }`

### Integration with study flow
- After viewing a summary, show a "Write in Your Own Words" prompt
- After practice questions, offer "Review Your Notes" option

---

## Part 5: Smart Adaptation (Behavioral Tracking)

### Tracking logic (client-side in existing hooks)
- Track time spent on videos vs text vs audio per session
- Track question performance by learning mode
- Store aggregated stats in `student_progress` table (reuse existing columns or add `preferred_mode_score` via migration)

### Recommendation engine (client-side)
- After every 5 study sessions, check if performance is better with a different mode
- Show a subtle suggestion banner: "You seem to do better with visual content. Want to switch?"
- Non-intrusive — student can dismiss or accept

---

## Implementation Order
1. Database migration (learning_style column + student_notes table)
2. Expanded video data file (`src/data/videos.ts`)
3. Updated Videos page
4. Onboarding learning style step
5. Profile hook + settings
6. SummaryModal personalization by learning style
7. Browser TTS integration
8. Active Notes component + analyze-notes edge function
9. Smart adaptation suggestions

---

## Technical Details

### Files to create
- `src/data/videos.ts` — ~150+ video entries from Cognito & IGCSE Study Buddy
- `src/components/ActiveNotes.tsx` — notes writing + AI analysis UI
- `src/components/LearningStyleSelector.tsx` — reusable style picker
- `src/pages/Settings.tsx` — settings page for learning style changes
- `supabase/functions/analyze-notes/index.ts` — AI notes analysis

### Files to modify
- `src/pages/Videos.tsx` — import from new data, add topic grouping
- `src/pages/Onboarding.tsx` — add learning style step
- `src/hooks/useProfile.tsx` — add learning_style field
- `src/components/SummaryModal.tsx` — adaptive rendering by style
- `src/components/Layout.tsx` — add Settings nav item
- `src/App.tsx` — add Settings route

### Database migration
```sql
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS learning_style text DEFAULT 'mixed';

CREATE TABLE public.student_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  subject_key text NOT NULL,
  topic_id text NOT NULL,
  subtopic text NOT NULL,
  note_text text NOT NULL,
  ai_feedback jsonb,
  improved_notes text,
  missing_concepts text[],
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.student_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own notes" ON public.student_notes
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

### TTS approach
Using the browser's native `SpeechSynthesis` API avoids needing any external API keys:
```typescript
const speak = (text: string, rate: number = 1) => {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
};
```

