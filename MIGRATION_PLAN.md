# Past-paper Upload and Syllabus Classification Migration Plan

## Scope and findings

- **Source repository:** `C:\Users\SURFACE BOOK3\Downloads\Syllabus mapper\syllabus-mapper`
- **Target repository:** `C:\Users\SURFACE BOOK3\z-scribe-hub`
- This is a planning document only. No application code or database has been changed.
- The source upload page is the root route in `src/routes/index.tsx`. It includes upload, practice, and library tabs; the parsing-job hook is local to that page and the state machine is in `src/lib/parse-job-store.ts`.
- The source classifier is **not a Supabase Edge Function**. It is the TanStack Start server route `src/routes/api/parse-stream.ts`. It extracts PDF text server-side, splits questions, sends the selected syllabus taxonomy to the AI, then streams classified question records to the browser.
- The source stores all classified question records as a JSON array in `public.shared_papers.questions`; it has no normalized per-question table.
- The target already has a PaperPractice page, local PDF processing, `paper-practice-ai` Edge Function, a `shared_papers` table, and a private `paper-practice` storage policy. The target's `shared_papers` schema is **not** compatible with the source schema, despite sharing the table name. Do not run the source `0000_shared_papers.sql` against the target database.
- The target Edge Function classifies against stored `syllabus_content_points` and uses the target AI provider. Preserve that design rather than copying the source server-only AI credentials/provider module into the client or replacing the target provider.

## Source-to-target file map

Target paths marked **existing** are already present and should be merged with, not overwritten by, the source implementation.

| Source path (`syllabus-mapper`) | Target path (`z-scribe-hub`) | Porting notes |
|---|---|---|
| `src/routes/index.tsx` | `src/pages/PaperPractice.tsx` (**existing**) | Source upload/practice/library page is monolithic. Merge only the needed UX; target already provides the page and route. |
| `src/lib/parse-job-store.ts` | `src/pages/PaperPractice.tsx` (**existing**) | Target keeps upload/sort progress in this page. Add a feature module only if a separate streaming job store is deliberately retained. |
| `src/routes/api/parse-stream.ts` | `supabase/functions/paper-practice-ai/index.ts` (**existing**) and `src/features/paper-practice/engine.ts` (**existing**) | The route is the source classifier, not an Edge Function. Port classification rules selectively. Target's Edge Function accepts extracted question batches and resolves output from stored syllabus points; PDF extraction stays in the browser. |
| `src/lib/pdf-text.server.ts` | `src/features/paper-practice/pdf.ts` (**existing**) | Source server text extraction differs from target browser PDF.js + OCR processing. Prefer the target implementation. |
| `src/lib/question-chunks.ts` | `src/features/paper-practice/pdf.ts` and `src/features/paper-practice/presentation.ts` (**existing**) | Source regex splitting and mark-scheme alignment can inform extraction tests; do not replace target's page-coordinate/table-aware segmentation wholesale. |
| `src/lib/taxonomy-compact.ts` | `supabase/functions/paper-practice-ai/index.ts` (**existing**) and target `syllabus_content_points` data | Source taxonomy is submitted by the browser. Target derives exact topic, subtopic, and objective from stored syllabus rows. |
| `src/lib/json-salvage.ts` | `src/features/paper-practice/model.ts` (**existing**) | Target already owns classification/grade schemas and salvage logic; compare behavior and port only missing cases. |
| `src/lib/lovable-ai.server.ts` | `supabase/functions/paper-practice-ai/index.ts` and `supabase/functions/_shared/gemini.ts` (**existing**) | Provider and fallback behavior differ. Do not copy server environment access into frontend files. Use the target's centralized AI and quota policy. |
| `src/lib/ai-config.ts` | `src/pages/AdminAI.tsx` and target AI provider modules (**existing**) | Source has Ollama settings and Cloudflare/Lovable fallback. Target has a central AI settings system; no separate settings page should be introduced for PaperPractice. |
| `src/lib/syllabi.ts` | `src/data/subjects.ts` (**existing**) and `supabase/migrations/20260602054550_41364f4e-4a14-4506-827c-90c1edf32b15.sql` | Compare source subject IDs/codes with target `subject_key` and content-point codes; seed missing points through a target migration, not from client-submitted taxonomy. |
| `src/lib/syllabi-extra.ts` | `src/data/subjects.ts` (**existing**) and `public.syllabus_content_points` | Same as above; preserve the target's canonical subject catalogue and stored objective wording. |
| `src/lib/question-types.ts` | `src/features/paper-practice/model.ts` (**existing**) | Map source `ParsedQuestion` fields to target `PaperQuestion`; they are not structurally interchangeable. |
| `src/lib/paper-library.ts` | `src/features/paper-practice/storage.ts` (**existing**) | Both use IndexedDB. Target's database is `zscribe-paper-practice`; preserve it and its account ownership checks. |
| `src/lib/shared-library.ts` | `src/features/paper-practice/storage.ts` (**existing**) | Map source `paper_name`/`paper_path`/`mark_scheme_path` to target `title`/`question_file`/`scheme_file`. Keep target owner ID, private-by-default behavior, and explicit share consent. |
| `src/integrations/supabase/client.ts` | `src/integrations/supabase/client.ts` (**existing**) | Continue using the target client; do not copy source project URL/key configuration. |
| `src/integrations/supabase/types.ts` | `src/integrations/supabase/types.ts` (**existing**) | Regenerate/update only if the target database schema is changed by a later approved migration. |
| `src/components/pdf-page-view.tsx` | `src/features/paper-practice/FigureViewer.tsx` and `src/components/QuestionFigure.tsx` (**existing**) | Target already has figure presentation and integrity validation. |
| `src/lib/figure-cache.ts` | `src/features/paper-practice/figureValidation.ts` and `src/features/paper-practice/storage.ts` (**existing**) | Source uploads shared PNG crops to `papers`; target validates/sanitizes stored figure URLs and keeps paper files in a private bucket. Do not copy public figure access policies. |
| `src/lib/figure-crop.ts`, `src/lib/figure-detect.ts`, `src/lib/pdf-worker.ts` | `src/features/paper-practice/pdf.ts`, `src/features/paper-practice/figureBounds.ts`, and `src/features/paper-practice/FigureViewer.tsx` (**existing**) | Compare crop-quality behavior and tests before porting; target has its own PDF-coordinate and connected-ink validation. |
| `src/components/ui/*` | `src/components/ui/*` (**existing**) | The target already contains shadcn-style controls used by its page. Do not copy generated UI primitives wholesale. |

### Adjacent marking flow (not required for upload/classification)

| Source path | Target path | Notes |
|---|---|---|
| `src/lib/mark-answer.functions.ts`, `src/lib/mark-answer.server.ts` | `src/features/paper-practice/engine.ts`, `src/features/paper-practice/PracticeView.tsx`, and `supabase/functions/paper-practice-ai/index.ts` (**existing**) | Target's Edge Function already supports marking. Keep its validation, quota checks, and target grading contract. |

### Separate automatic-library feature (out of scope for manual upload)

The source's Cambridge harvester/queue is a separate feature, not a dependency of manual PDF upload and classification. If it is requested later, inspect and port these as a separate unit:

- `src/components/automatic-library.tsx`
- `src/routes/automatic-library.tsx`
- `src/routes/automatic-library_.$paperId.tsx`
- `src/lib/auto-ingest.ts`
- `src/lib/auto-ingest.functions.ts`
- `src/lib/automatic-library-status.ts`
- `drizzle/migrations/0002_auto_ingest_jobs.sql`
- `drizzle/migrations/0003_auto_ingest_pause.sql`
- `drizzle/migrations/0005_auto_ingest_lease_recovery.sql`

These queue migrations also add `board` and `source_key` columns to the source `shared_papers` table. Do not apply them as part of the manual upload migration.

## Database and storage plan

### Existing source schema

The source's classified questions are JSON objects in `shared_papers.questions`, not rows in a separate `classified_questions` table. The source database files are:

- `drizzle/migrations/0000_shared_papers.sql` - `shared_papers` and initial broad table/storage policies.
- `drizzle/migrations/0001_figure_images_policy.sql` - figure PNG insert policy for the `papers` bucket.
- `drizzle/migrations/0004_restrict_paper_file_reads.sql` - replaces unrestricted PDF reads with reads for registered paper files and figure PNGs.

The source SQL assumes a `papers` Storage bucket already exists; it does not create that bucket. Its anonymous read/share/upload policies are not appropriate for the target's owner-controlled library and must not be copied.

### Target schema already in place

- `drizzle/migrations/0006_paper_practice_library.sql` creates `public.shared_papers` with `owner_id`, `title`, `subject`, `is_shared`, `questions` JSONB, `question_file`, `scheme_file`, and `created_at`, plus owner/share RLS and private storage policies.
- `supabase/migrations/20260602054550_41364f4e-4a14-4506-827c-90c1edf32b15.sql` creates `public.syllabus_content_points`; `paper-practice-ai` reads this table for classification.
- There is no need to create a second classified-question table. Keep classified questions in the existing `questions` JSONB array.
- Because `shared_papers` already exists with different required columns, map source fields to target fields rather than creating another table with the same name:
  - source `paper_name` -> target `title`
  - source `subject_id` -> target `subject` (optionally preserve the source key in `subject_id`)
  - source `paper_path` -> target `question_file`
  - source `mark_scheme_path` -> target `scheme_file`
  - source `questions` -> target `questions`

### Target-safe SQL for PaperPractice storage

The target already has this table and its RLS policies in `drizzle/migrations/0006_paper_practice_library.sql`. The following is the complete target-compatible DDL for a fresh database, with `IF NOT EXISTS`/policy replacement for safe reapplication. It intentionally keeps the target's owner-scoped schema instead of reproducing the source's permissive `shared_papers` table. Apply it only after checking the target database state.

```sql
CREATE TABLE IF NOT EXISTS public.shared_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  subject text NOT NULL,
  is_shared boolean NOT NULL DEFAULT false,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(questions) = 'array'),
  question_file text,
  scheme_file text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_papers TO authenticated;
GRANT ALL ON public.shared_papers TO service_role;
ALTER TABLE public.shared_papers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS paper_read ON public.shared_papers;
CREATE POLICY paper_read ON public.shared_papers
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR is_shared);

DROP POLICY IF EXISTS paper_insert ON public.shared_papers;
CREATE POLICY paper_insert ON public.shared_papers
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS paper_update ON public.shared_papers;
CREATE POLICY paper_update ON public.shared_papers
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS paper_delete ON public.shared_papers;
CREATE POLICY paper_delete ON public.shared_papers
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS shared_papers_library_idx
  ON public.shared_papers (is_shared, created_at DESC);
CREATE INDEX IF NOT EXISTS shared_papers_owner_idx
  ON public.shared_papers (owner_id, created_at DESC);

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'paper-practice',
  'paper-practice',
  false,
  20971520,
  ARRAY['application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS paper_files_read ON storage.objects;
CREATE POLICY paper_files_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'paper-practice'
    AND EXISTS (
      SELECT 1 FROM public.shared_papers p
      WHERE p.id::text = (storage.foldername(name))[2]
        AND p.owner_id::text = (storage.foldername(name))[1]
        AND (p.owner_id = auth.uid() OR p.is_shared)
    )
  );

DROP POLICY IF EXISTS paper_files_insert ON storage.objects;
CREATE POLICY paper_files_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'paper-practice'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.shared_papers p
      WHERE p.id::text = (storage.foldername(name))[2]
        AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS paper_files_delete ON storage.objects;
CREATE POLICY paper_files_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'paper-practice'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
```

If existing target papers also need source-only display metadata, add these nullable columns separately; source paths map to `question_file`/`scheme_file` rather than adding duplicate path columns:

```sql
ALTER TABLE public.shared_papers
  ADD COLUMN IF NOT EXISTS subject_id text,
  ADD COLUMN IF NOT EXISTS subject_label text,
  ADD COLUMN IF NOT EXISTS mark_scheme_name text,
  ADD COLUMN IF NOT EXISTS question_count integer NOT NULL DEFAULT 0;

UPDATE public.shared_papers
SET question_count = CASE
  WHEN jsonb_typeof(questions) = 'array' THEN jsonb_array_length(questions)
  ELSE 0
END
WHERE question_count = 0;

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'paper-practice',
  'paper-practice',
  false,
  20971520,
  ARRAY['application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
```

The target's existing RLS/storage policies are in `drizzle/migrations/0006_paper_practice_library.sql`; retain them. They require authenticated ownership and paths of the form `<owner_id>/<paper_id>/<filename>`. The source's random-folder paths (`<random_id>/paper.pdf`) must be adapted before upload. If figure PNGs are to be stored in Cloud Storage, design a separate authenticated policy and allowed MIME type; the source's public policy must not be reused.

Before any later app-code migration, verify that `syllabus_content_points` contains active rows for every source subject/code that PaperPractice will classify. The source sends static taxonomy from `src/lib/syllabi.ts` and `src/lib/syllabi-extra.ts`; the target Edge Function instead requires seeded database objectives. Missing target rows cause classification to return an error rather than falling back to invented classifications.

## Recommended implementation order (future work)

1. Compare source taxonomy codes with active target `syllabus_content_points`; add only missing syllabus data in a reviewed target migration.
2. Keep the existing target upload page, PDF segmentation, local library, Edge Function, AI quota checks, and private storage design. Port source-specific UX or classification prompt improvements selectively.
3. If source metadata is needed, apply the target-safe SQL above and update generated Supabase types.
4. Adapt field mapping and file paths in `src/features/paper-practice/storage.ts`; preserve authentication, private-by-default sharing, and explicit consent.
5. Add focused tests for any changed PDF segmentation, taxonomy validation, and classification response mapping.
