ALTER TABLE public.shared_papers
  ADD COLUMN IF NOT EXISTS source_file text,
  ADD COLUMN IF NOT EXISTS paper_pdf_name text,
  ADD COLUMN IF NOT EXISTS scheme_pdf_name text,
  ADD COLUMN IF NOT EXISTS source_pdf_name text,
  ADD COLUMN IF NOT EXISTS hub_subject_code text,
  ADD COLUMN IF NOT EXISTS hub_attempt_id uuid,
  ADD COLUMN IF NOT EXISTS upload_state text,
  ADD COLUMN IF NOT EXISTS upload_progress smallint,
  ADD COLUMN IF NOT EXISTS upload_current text,
  ADD COLUMN IF NOT EXISTS upload_error text,
  ADD COLUMN IF NOT EXISTS upload_started_at timestamptz;

ALTER TABLE public.shared_papers
  ADD CONSTRAINT shared_papers_upload_state_check
  CHECK (upload_state IS NULL OR upload_state IN ('preparing', 'processing', 'completed', 'partial', 'failed', 'interrupted'));

ALTER TABLE public.shared_papers
  ADD CONSTRAINT shared_papers_upload_progress_check
  CHECK (upload_progress IS NULL OR upload_progress BETWEEN 0 AND 100);
