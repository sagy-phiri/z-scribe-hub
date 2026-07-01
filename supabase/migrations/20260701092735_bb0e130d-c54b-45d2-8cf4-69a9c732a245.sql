
-- 1) syllabus_versions
CREATE TABLE IF NOT EXISTS public.syllabus_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  subject_code text,
  exam_year text,
  source_filename text,
  raw_markdown text NOT NULL,
  page_count int,
  ingest_status text NOT NULL DEFAULT 'raw' CHECK (ingest_status IN ('raw','ingesting','ingested','failed')),
  ingest_error text,
  ingested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject, exam_year)
);
GRANT SELECT ON public.syllabus_versions TO authenticated;
GRANT ALL ON public.syllabus_versions TO service_role;
ALTER TABLE public.syllabus_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins manage syllabus_versions" ON public.syllabus_versions
  FOR ALL TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY "Authenticated read syllabus_versions" ON public.syllabus_versions
  FOR SELECT TO authenticated USING (true);
CREATE TRIGGER trg_syllabus_versions_updated
  BEFORE UPDATE ON public.syllabus_versions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Extend syllabus_content_points
ALTER TABLE public.syllabus_content_points
  ADD COLUMN IF NOT EXISTS syllabus_version_id uuid REFERENCES public.syllabus_versions(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS objective_text text,
  ADD COLUMN IF NOT EXISTS command_word text,
  ADD COLUMN IF NOT EXISTS skill_type text,
  ADD COLUMN IF NOT EXISTS paper text,
  ADD COLUMN IF NOT EXISTS tier text,
  ADD COLUMN IF NOT EXISTS marks_weight int,
  ADD COLUMN IF NOT EXISTS vocabulary jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS prerequisites jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS notes text;

CREATE INDEX IF NOT EXISTS idx_syllabus_content_points_version
  ON public.syllabus_content_points(syllabus_version_id);

-- 3) question_generation_jobs
CREATE TABLE IF NOT EXISTS public.question_generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_point_id uuid NOT NULL REFERENCES public.syllabus_content_points(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text,
  subtopic text,
  target_count int NOT NULL DEFAULT 3,
  difficulty_mix jsonb DEFAULT '{"easy":1,"medium":1,"hard":1}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed','skipped')),
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  last_run_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.question_generation_jobs TO service_role;
ALTER TABLE public.question_generation_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins read question_generation_jobs" ON public.question_generation_jobs
  FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE TRIGGER trg_qgen_jobs_updated
  BEFORE UPDATE ON public.question_generation_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_qgen_jobs_status ON public.question_generation_jobs(status, last_run_at);
