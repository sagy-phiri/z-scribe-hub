
-- =========================================================
-- 1. Extend existing tables (additive)
-- =========================================================
ALTER TABLE public.question_generation_jobs
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'assess',
  ADD COLUMN IF NOT EXISTS payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS priority int NOT NULL DEFAULT 100;

ALTER TABLE public.syllabus_content_points
  ADD COLUMN IF NOT EXISTS coverage_target int NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS priority_score numeric NOT NULL DEFAULT 1.0;

-- =========================================================
-- 2. Chunked ingestion queue
-- =========================================================
CREATE TABLE IF NOT EXISTS public.syllabus_ingest_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  syllabus_version_id uuid NOT NULL REFERENCES public.syllabus_versions(id) ON DELETE CASCADE,
  subject text NOT NULL,
  chunk_level text NOT NULL CHECK (chunk_level IN ('topic','subtopic','objective')),
  chunk_index int NOT NULL,
  parent_chunk_id uuid REFERENCES public.syllabus_ingest_chunks(id) ON DELETE CASCADE,
  topic_id text,
  topic_name text,
  subtopic text,
  raw_markdown text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed','skipped')),
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  last_run_at timestamptz,
  completed_at timestamptz,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sic_pending ON public.syllabus_ingest_chunks(status, chunk_level, chunk_index);
CREATE INDEX IF NOT EXISTS idx_sic_version ON public.syllabus_ingest_chunks(syllabus_version_id);
GRANT SELECT ON public.syllabus_ingest_chunks TO authenticated;
GRANT ALL ON public.syllabus_ingest_chunks TO service_role;
ALTER TABLE public.syllabus_ingest_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read chunks" ON public.syllabus_ingest_chunks FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage chunks" ON public.syllabus_ingest_chunks FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 3. Command word registry
-- =========================================================
CREATE TABLE IF NOT EXISTS public.command_words (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  word text UNIQUE NOT NULL,
  definition text NOT NULL,
  evidence_required text NOT NULL,
  typical_marks int NOT NULL DEFAULT 1,
  skill_level text NOT NULL DEFAULT 'recall',
  examples jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.command_words TO anon, authenticated;
GRANT ALL ON public.command_words TO service_role;
ALTER TABLE public.command_words ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read command words" ON public.command_words FOR SELECT USING (true);
CREATE POLICY "admin manage command words" ON public.command_words FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

INSERT INTO public.command_words (word, definition, evidence_required, typical_marks, skill_level) VALUES
 ('define','Give the precise meaning of a term','One-sentence formal definition using key terms',1,'recall'),
 ('state','Give a specific answer without explanation','A short factual answer',1,'recall'),
 ('name','Identify with a name','A single correct name',1,'recall'),
 ('identify','Recognise and name from context or figure','The correct label from the source',1,'recall'),
 ('describe','Give the main features/steps of a process or pattern','2-4 sentences covering the key features in order',3,'understanding'),
 ('explain','Give reasons or causes','A "because" chain linking cause to effect using scientific terms',3,'understanding'),
 ('compare','Give similarities AND differences','Paired points that reference both items',3,'analysis'),
 ('contrast','Give differences only','Paired difference points',2,'analysis'),
 ('suggest','Apply knowledge to a new situation with reasoning','A plausible answer justified with a reason',2,'application'),
 ('predict','State what will happen based on evidence','A specific prediction supported by the data',2,'application'),
 ('deduce','Reach a conclusion from evidence','A conclusion + the evidence that leads to it',2,'analysis'),
 ('interpret','Explain what data or a figure means','A statement of the trend/meaning + supporting values',3,'analysis'),
 ('analyse','Break down data to show pattern/relationship','Trend + comparison + reason',4,'analysis'),
 ('evaluate','Judge with evidence for and against','For + against + justified conclusion',4,'evaluation'),
 ('calculate','Work out a numerical answer','Working shown + correct units',2,'application'),
 ('determine','Work out from data with method','Method + calculation + answer with units',3,'application'),
 ('estimate','Give an approximate value with reasoning','Value + brief justification',2,'application'),
 ('construct','Build a diagram/graph/equation','Correctly assembled artefact with labels',3,'practical'),
 ('draw','Produce a labelled diagram or graph','Accurate drawing with required labels',3,'practical'),
 ('label','Add correct names to a diagram','Correct labels at correct positions',2,'practical'),
 ('outline','Give the main points only','Bulleted or numbered main points',2,'understanding'),
 ('justify','Give reasons for a decision or answer','A choice + supporting reasoning',3,'evaluation'),
 ('give a reason','Provide one supporting reason','A "because" clause',1,'understanding')
ON CONFLICT (word) DO NOTHING;

-- =========================================================
-- 4. Assessment blueprints (the plan before generation)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.assessment_blueprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_point_id uuid NOT NULL REFERENCES public.syllabus_content_points(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text,
  subtopic text,
  assessment_objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  skill_level text NOT NULL DEFAULT 'understanding',
  difficulty text NOT NULL DEFAULT 'medium',
  command_words jsonb NOT NULL DEFAULT '[]'::jsonb,
  required_visuals jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_marks int NOT NULL DEFAULT 6,
  scenario_type text,
  real_world_context text,
  common_misconceptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  dependency_chain jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','used','rejected')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ab_cp ON public.assessment_blueprints(content_point_id);
GRANT SELECT ON public.assessment_blueprints TO authenticated;
GRANT ALL ON public.assessment_blueprints TO service_role;
ALTER TABLE public.assessment_blueprints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read blueprints" ON public.assessment_blueprints FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage blueprints" ON public.assessment_blueprints FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 5. Assessment objects (one complete exam-style assessment)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.assessment_objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id uuid REFERENCES public.assessment_blueprints(id) ON DELETE SET NULL,
  content_point_id uuid NOT NULL REFERENCES public.syllabus_content_points(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text,
  subtopic text,
  title text,
  scenario text NOT NULL,
  scenario_type text,
  scenario_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  required_visuals jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_marks int NOT NULL DEFAULT 0,
  difficulty text NOT NULL DEFAULT 'medium',
  assessment_objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  command_words_used jsonb NOT NULL DEFAULT '[]'::jsonb,
  examiner_notes text,
  common_misconceptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  revision_advice text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_qa' CHECK (status IN ('pending_qa','approved','needs_revision','rejected','published')),
  qa_score numeric,
  qa_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_by_model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ao_cp ON public.assessment_objects(content_point_id);
CREATE INDEX IF NOT EXISTS idx_ao_status ON public.assessment_objects(status);
GRANT SELECT ON public.assessment_objects TO authenticated;
GRANT ALL ON public.assessment_objects TO service_role;
ALTER TABLE public.assessment_objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read assessments" ON public.assessment_objects FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage assessments" ON public.assessment_objects FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 6. Question chain inside each assessment
-- =========================================================
CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.assessment_objects(id) ON DELETE CASCADE,
  part_label text NOT NULL,
  order_index int NOT NULL,
  depends_on jsonb NOT NULL DEFAULT '[]'::jsonb,
  command_word text NOT NULL,
  question_text text NOT NULL,
  marks int NOT NULL DEFAULT 1,
  mark_scheme jsonb NOT NULL DEFAULT '[]'::jsonb,
  accepted_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_answer text,
  visual_ref text,
  assessment_objective text,
  skill_level text,
  common_mistakes jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_aq_assess ON public.assessment_questions(assessment_id, order_index);
GRANT SELECT ON public.assessment_questions TO authenticated;
GRANT ALL ON public.assessment_questions TO service_role;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read assess q" ON public.assessment_questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage assess q" ON public.assessment_questions FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 7. QA results per assessment
-- =========================================================
CREATE TABLE IF NOT EXISTS public.assessment_qa_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.assessment_objects(id) ON DELETE CASCADE,
  check_name text NOT NULL,
  passed boolean NOT NULL,
  severity text NOT NULL DEFAULT 'warning' CHECK (severity IN ('info','warning','error','fatal')),
  details text,
  suggested_fix text,
  regenerated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_qa_assess ON public.assessment_qa_results(assessment_id);
GRANT SELECT ON public.assessment_qa_results TO authenticated;
GRANT ALL ON public.assessment_qa_results TO service_role;
ALTER TABLE public.assessment_qa_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read qa" ON public.assessment_qa_results FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage qa" ON public.assessment_qa_results FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 8. Coverage snapshot per syllabus objective
-- =========================================================
CREATE TABLE IF NOT EXISTS public.syllabus_coverage (
  content_point_id uuid PRIMARY KEY REFERENCES public.syllabus_content_points(id) ON DELETE CASCADE,
  subject text NOT NULL,
  assessments_count int NOT NULL DEFAULT 0,
  approved_count int NOT NULL DEFAULT 0,
  assessment_objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  command_words_used jsonb NOT NULL DEFAULT '[]'::jsonb,
  difficulty_distribution jsonb NOT NULL DEFAULT '{}'::jsonb,
  visual_types jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_types jsonb NOT NULL DEFAULT '[]'::jsonb,
  coverage_score numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.syllabus_coverage TO authenticated;
GRANT ALL ON public.syllabus_coverage TO service_role;
ALTER TABLE public.syllabus_coverage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read coverage" ON public.syllabus_coverage FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage coverage" ON public.syllabus_coverage FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 9. Autonomous engine control state
-- =========================================================
CREATE TABLE IF NOT EXISTS public.autonomous_engine_state (
  id int PRIMARY KEY DEFAULT 1,
  running boolean NOT NULL DEFAULT true,
  paused_reason text,
  last_tick_at timestamptz,
  jobs_processed_today int NOT NULL DEFAULT 0,
  daily_job_budget int NOT NULL DEFAULT 40,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (id = 1)
);
INSERT INTO public.autonomous_engine_state (id) VALUES (1) ON CONFLICT DO NOTHING;
GRANT SELECT ON public.autonomous_engine_state TO authenticated;
GRANT ALL ON public.autonomous_engine_state TO service_role;
ALTER TABLE public.autonomous_engine_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read engine state" ON public.autonomous_engine_state FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage engine state" ON public.autonomous_engine_state FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));

-- =========================================================
-- 10. Coverage refresh helper
-- =========================================================
CREATE OR REPLACE FUNCTION public.refresh_syllabus_coverage(p_content_point_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_subject text;
BEGIN
  SELECT subject_key INTO v_subject FROM public.syllabus_content_points WHERE id = p_content_point_id;
  IF v_subject IS NULL THEN RETURN; END IF;

  INSERT INTO public.syllabus_coverage (content_point_id, subject, assessments_count, approved_count,
    assessment_objectives, command_words_used, difficulty_distribution, coverage_score, updated_at)
  SELECT
    p_content_point_id,
    v_subject,
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE status IN ('approved','published'))::int,
    COALESCE(jsonb_agg(DISTINCT ao_elem) FILTER (WHERE ao_elem IS NOT NULL), '[]'::jsonb),
    COALESCE(jsonb_agg(DISTINCT cw_elem) FILTER (WHERE cw_elem IS NOT NULL), '[]'::jsonb),
    jsonb_build_object(
      'easy',   COUNT(*) FILTER (WHERE difficulty='easy'),
      'medium', COUNT(*) FILTER (WHERE difficulty='medium'),
      'hard',   COUNT(*) FILTER (WHERE difficulty='hard')
    ),
    LEAST(COUNT(*) FILTER (WHERE status IN ('approved','published'))::numeric / NULLIF(3,0), 1.0),
    now()
  FROM public.assessment_objects
  LEFT JOIN LATERAL jsonb_array_elements_text(assessment_objectives) ao_elem ON true
  LEFT JOIN LATERAL jsonb_array_elements_text(command_words_used) cw_elem ON true
  WHERE content_point_id = p_content_point_id
  GROUP BY content_point_id
  ON CONFLICT (content_point_id) DO UPDATE SET
    assessments_count = EXCLUDED.assessments_count,
    approved_count = EXCLUDED.approved_count,
    assessment_objectives = EXCLUDED.assessment_objectives,
    command_words_used = EXCLUDED.command_words_used,
    difficulty_distribution = EXCLUDED.difficulty_distribution,
    coverage_score = EXCLUDED.coverage_score,
    updated_at = now();
END $$;
