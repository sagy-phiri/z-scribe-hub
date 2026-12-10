# Z-Scribe Fix Report

## Route status

| Route | Page file | Who can open | Purpose | Status |
|---|---|---|---|---|
| `/` | `RootRedirect.tsx` | Everyone | Send students to dashboard or sign-in | Works |
| `/landing` | `Landing.tsx` | Everyone | Public landing page | Works with limits |
| `/auth` | `Auth.tsx` | Everyone | Sign in and sign up | Works with limits |
| `/reset-password` | `ResetPassword.tsx` | Everyone | Set a new password | Works |
| `/setup-passkey` | `SetupPasskey.tsx` | Signed-in students | Optional passkey setup | Works |
| `/onboarding` | `Onboarding.tsx` | Signed-in students | Complete account setup | Works |
| `/dashboard` | `Index.tsx` | Signed-in students | Personal dashboard | Works with limits |
| `/subjects` | `Subjects.tsx` | Signed-in students | Subject, summary and practice hub | Works with limits |
| `/progress` | `Progress.tsx` | Signed-in students | Progress and mastery overview | Works |
| `/timetable` | `Timetable.tsx` | Signed-in students | Personal study timetable | Works |
| `/reports` | `Reports.tsx` | Signed-in students | Examiner reports | Works with limits |
| `/syllabi` | `Syllabi.tsx` | Signed-in students | Syllabus files and content | Works with limits |
| `/videos` | `Videos.tsx` | Signed-in students | Study video library | Works with limits |
| `/chat` | `Chat.tsx` | Signed-in students | AI tutor | Works with limits |
| `/chat/:threadId` | `Chat.tsx` | Signed-in students | Existing tutor conversation | Works with limits |
| `/scanner` | `Scanner.tsx` | Signed-in students | Photo-to-solution scanner | Works with limits |
| `/settings` | `Settings.tsx` | Signed-in students | Account settings | Works |
| `/exam` | `ExamSimulator.tsx` | Signed-in students | Timed mock exams | Works with limits |
| `/paper-practice` | `PaperPractice.tsx` | Signed-in students | Past-paper practice | Works with limits |
| `/papers` | `PaperPractice.tsx` | Signed-in students | Past-paper library | Works with limits |
| `/leaderboards` | `Leaderboards.tsx` | Signed-in students | National and school boards | Works with limits |
| `/buddies` | `Buddies.tsx` | Signed-in students | Study buddies | Works |
| `/buddy/:code` | `BuddyInvite.tsx` | Everyone; accepts after sign-in | Accept study-buddy invite | Works |
| `/pilot` | `Pilot.tsx` | Signed-in authorised users | Pilot school statistics | Works with limits |
| `/admin` | `AdminDashboard.tsx` | Admin or super admin | Admin overview | Works |
| `/admin/videos` | `AdminVideos.tsx` | Admin or super admin | Video channel and coverage management | Works with limits |
| `/admin/ai` | `AdminAI.tsx` | Admin or super admin | AI provider settings and health | Works with limits |
| `/admin/examiner` | `AdminExaminer.tsx` | Admin or super admin | Examiner queue | Works |
| `/admin/summary-studio` | `SummaryStudio.tsx` | Admin or super admin | Summary authoring | Works |
| `/admin/subject-builder` | `SubjectBuilder.tsx` | Admin or super admin | Subject catalogue authoring | Works |
| `/admin/questions-studio` | `QuestionsStudio.tsx` | Admin or super admin | Question authoring | Works |
| `/admin/visuals-studio` | `VisualsStudio.tsx` | Admin or super admin | Visual authoring | Works |
| `/admin/users-roles` | `UsersRoles.tsx` | Admin or super admin | Role management | Works |
| `*` | `NotFound.tsx` | Everyone | Friendly missing-page state | Works |

## Added migration

- `supabase/migrations/20261210120000_unified_attempt_recording.sql`
  - adds server-authoritative `record_attempt`, practice reset records, timetable replacement, profile planning fields, video channel/video tables, active-video columns, and syllabus administrative junk filtering.

## Added or rewritten edge functions

- `supabase/functions/generate-timetable/index.ts`
- `supabase/functions/sync-channel-videos/index.ts`
- `supabase/functions/find-videos/index.ts`
- `supabase/functions/ingest-syllabus/index.ts`
- `supabase/functions/ingest-syllabus-chunked/index.ts`

## Secrets and external setup needed

- `YOUTUBE_API_KEY`
- Existing provider secrets for chat, exams, diagrams and scanning; those are unchanged and need to remain configured for their features.
- Google, Microsoft and passkey providers are controlled by existing auth configuration.

## Syllabus cleanup

The new migration soft-deactivates matching syllabus administration and grade-description rows and records `inactive_reason = 'Administrative or grading text'`. Exact rows and subject counts can only be confirmed after the migration runs against the deployed database. The migration is safe to rerun.

Matched patterns include candidate record cards, internal moderation, centre/moderation text, grade candidate descriptions, statements of results, certificates, private candidates, special learning needs, stapling/index instructions and total marks.

## Subjects without content

Subjects with no active syllabus rows must be reported by querying the deployed database after the migration. The canonical frontend subject catalogue remains in `src/data/subjects.ts`.

## Verification

- `npm run lint:colors`: passed.
- Focused route and attempt queue tests: passed.
- Application TypeScript check: passed.
- `npm run build`: passed.
- Full Vitest suite: 180 of 180 tests passed.

## IGCSE Maths channel

The migration seeds `@igcsemaths` as a working assumption. Confirm this exact YouTube handle in `video_channels` and update it if the channel owner uses a different handle.

## Phone test checklist

1. Open Z-Scribe on a phone and sign up.
2. Complete name, school and subject setup.
3. Confirm onboarding reaches the dashboard.
4. Open Subjects and choose one subject.
5. Open a subtopic, play its video and return.
6. Read the summary.
7. Start practice and mark one answer.
8. Confirm the XP animation and dashboard XP change.
9. Open Progress and verify XP and mastery agree.
10. Open Leaderboards and confirm XP agrees.
11. Open Timetable and untick or keep profile subjects.
12. Plan the week and confirm the old timetable remains unchanged if planning fails.
13. Open Videos and try All subjects and search.
14. Open Chat and send a maths question.
15. Open Scanner and upload or photograph a clear page.
16. Open Exam and start a mock paper.
17. Submit the exam and confirm XP rises.
18. Open Paper Practice and upload a text PDF.
19. Mark one past-paper part and confirm XP rises.
20. Open Settings and save personal details and subjects.
21. Sign out and sign back in.
22. Confirm no passkey setup is forced.

## Changes beyond the brief

- Added a lightweight custom PWA manifest and service worker instead of introducing a new build dependency.
- Added a route-link test that scans menu items and internal navigation.
- Assumed `@igcsemaths` for the IGCSE Maths channel pending owner confirmation.
