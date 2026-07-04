
-- Phase 4: self-improvement loop
ALTER TABLE public.assessment_objects
  ADD COLUMN IF NOT EXISTS attempts_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_score numeric,
  ADD COLUMN IF NOT EXISTS success_rate numeric,
  ADD COLUMN IF NOT EXISTS revision_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_revised_at timestamptz,
  ADD COLUMN IF NOT EXISTS retired_at timestamptz,
  ADD COLUMN IF NOT EXISTS retire_reason text;

CREATE INDEX IF NOT EXISTS idx_ao_retired ON public.assessment_objects(retired_at) WHERE retired_at IS NULL;

CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assessment_id uuid NOT NULL REFERENCES public.assessment_objects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  awarded_total integer NOT NULL,
  max_total integer NOT NULL,
  percent numeric NOT NULL,
  part_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.assessment_attempts TO authenticated;
GRANT ALL ON public.assessment_attempts TO service_role;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user insert own attempt" ON public.assessment_attempts
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user read own attempt" ON public.assessment_attempts
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_super_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_att_assess ON public.assessment_attempts(assessment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_att_user ON public.assessment_attempts(user_id, created_at DESC);

-- RPC to record attempt + roll up stats atomically
CREATE OR REPLACE FUNCTION public.record_assessment_attempt(
  p_assessment_id uuid,
  p_awarded integer,
  p_max integer,
  p_percent numeric,
  p_part_scores jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  INSERT INTO public.assessment_attempts(assessment_id, user_id, awarded_total, max_total, percent, part_scores)
  VALUES (p_assessment_id, v_uid, p_awarded, p_max, p_percent, COALESCE(p_part_scores, '{}'::jsonb));

  UPDATE public.assessment_objects ao
     SET attempts_count = ao.attempts_count + 1,
         avg_score = (
           SELECT ROUND(AVG(percent)::numeric, 2) FROM public.assessment_attempts WHERE assessment_id = p_assessment_id
         ),
         success_rate = (
           SELECT ROUND((COUNT(*) FILTER (WHERE percent >= 60))::numeric / GREATEST(COUNT(*),1), 3)
             FROM public.assessment_attempts WHERE assessment_id = p_assessment_id
         ),
         updated_at = now()
   WHERE id = p_assessment_id;
END; $$;

-- RPC that flags assessments needing improvement based on live student data
CREATE OR REPLACE FUNCTION public.auto_flag_assessments()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_too_hard int; v_too_easy int; v_retired int;
BEGIN
  -- Too hard: <25% success after >=8 attempts → needs_revision
  UPDATE public.assessment_objects
     SET status = 'needs_revision', updated_at = now()
   WHERE status IN ('approved','published')
     AND attempts_count >= 8
     AND success_rate < 0.25
     AND retired_at IS NULL;
  GET DIAGNOSTICS v_too_hard = ROW_COUNT;

  -- Too easy: >95% success after >=8 attempts → needs_revision (harder)
  UPDATE public.assessment_objects
     SET status = 'needs_revision', updated_at = now()
   WHERE status IN ('approved','published')
     AND attempts_count >= 8
     AND success_rate > 0.95
     AND retired_at IS NULL;
  GET DIAGNOSTICS v_too_easy = ROW_COUNT;

  -- Retire: has been revised 3+ times and still failing badly
  UPDATE public.assessment_objects
     SET retired_at = now(),
         retire_reason = 'chronic_low_quality',
         status = 'rejected',
         updated_at = now()
   WHERE revision_count >= 3
     AND attempts_count >= 12
     AND success_rate < 0.20
     AND retired_at IS NULL;
  GET DIAGNOSTICS v_retired = ROW_COUNT;

  RETURN jsonb_build_object('flagged_hard', v_too_hard, 'flagged_easy', v_too_easy, 'retired', v_retired);
END; $$;
