
-- =========================================================
-- Biology Question Engine v2 schema
-- =========================================================

-- 1. biology_syllabus_points
CREATE TABLE IF NOT EXISTS public.biology_syllabus_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  subtopic text NOT NULL,
  content_point text NOT NULL,
  learning_objective text NOT NULL,
  keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  command_words jsonb NOT NULL DEFAULT '[]'::jsonb,
  common_mistakes jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_angles jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_visuals jsonb NOT NULL DEFAULT '[]'::jsonb,
  exam_notes text,
  difficulty_level text NOT NULL DEFAULT 'medium',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.biology_syllabus_points TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.biology_syllabus_points TO authenticated;
GRANT ALL ON public.biology_syllabus_points TO service_role;

ALTER TABLE public.biology_syllabus_points ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads syllabus points" ON public.biology_syllabus_points;
CREATE POLICY "Anyone reads syllabus points" ON public.biology_syllabus_points FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage syllabus points" ON public.biology_syllabus_points;
CREATE POLICY "Admins manage syllabus points" ON public.biology_syllabus_points
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS idx_bio_syllabus_topic ON public.biology_syllabus_points(topic, subtopic, is_active);

-- 2. biology_question_templates
CREATE TABLE IF NOT EXISTS public.biology_question_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text UNIQUE NOT NULL,
  title text NOT NULL,
  question_type text NOT NULL,
  command_word text NOT NULL,
  assessment_objective text NOT NULL,
  min_marks integer NOT NULL DEFAULT 1,
  max_marks integer NOT NULL DEFAULT 6,
  stem_required boolean NOT NULL DEFAULT false,
  parts_required boolean NOT NULL DEFAULT false,
  visual_required boolean NOT NULL DEFAULT false,
  template_description text,
  question_pattern text,
  marking_pattern jsonb NOT NULL DEFAULT '[]'::jsonb,
  validation_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.biology_question_templates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.biology_question_templates TO authenticated;
GRANT ALL ON public.biology_question_templates TO service_role;

ALTER TABLE public.biology_question_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads templates" ON public.biology_question_templates;
CREATE POLICY "Anyone reads templates" ON public.biology_question_templates FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage templates" ON public.biology_question_templates;
CREATE POLICY "Admins manage templates" ON public.biology_question_templates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 3. question_generation_runs
CREATE TABLE IF NOT EXISTS public.question_generation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid,
  subject text NOT NULL DEFAULT 'Biology',
  topic text NOT NULL,
  subtopic text NOT NULL,
  requested_count integer NOT NULL,
  generated_count integer NOT NULL DEFAULT 0,
  rejected_count integer NOT NULL DEFAULT 0,
  provider text,
  model text,
  status text NOT NULL DEFAULT 'started',
  error_message text,
  debug jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_generation_runs TO authenticated;
GRANT ALL ON public.question_generation_runs TO service_role;

ALTER TABLE public.question_generation_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage gen runs" ON public.question_generation_runs;
CREATE POLICY "Admins manage gen runs" ON public.question_generation_runs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 4. question_generation_rejections
CREATE TABLE IF NOT EXISTS public.question_generation_rejections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid REFERENCES public.question_generation_runs(id) ON DELETE CASCADE,
  question_number integer,
  reason text NOT NULL,
  raw_question jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_generation_rejections TO authenticated;
GRANT ALL ON public.question_generation_rejections TO service_role;

ALTER TABLE public.question_generation_rejections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage gen rejections" ON public.question_generation_rejections;
CREATE POLICY "Admins manage gen rejections" ON public.question_generation_rejections
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 5. zscribe_questions: add only missing columns
ALTER TABLE public.zscribe_questions
  ADD COLUMN IF NOT EXISTS template_key text,
  ADD COLUMN IF NOT EXISTS syllabus_point_id uuid,
  ADD COLUMN IF NOT EXISTS generation_run_id uuid,
  ADD COLUMN IF NOT EXISTS validation_status text DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS validation_errors jsonb DEFAULT '[]'::jsonb;
