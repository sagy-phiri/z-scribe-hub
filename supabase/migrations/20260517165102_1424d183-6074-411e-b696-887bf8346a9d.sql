
-- AI response cache
CREATE TABLE public.ai_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text NOT NULL,
  user_id uuid,
  prompt_type text NOT NULL,
  input_hash text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (prompt_type, input_hash)
);
CREATE INDEX idx_ai_cache_lookup ON public.ai_cache (prompt_type, input_hash);
ALTER TABLE public.ai_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_cache readable by authenticated" ON public.ai_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "ai_cache readable by anon" ON public.ai_cache FOR SELECT TO anon USING (true);

-- Daily AI usage per student
CREATE TABLE public.ai_usage_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, usage_date)
);
ALTER TABLE public.ai_usage_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own ai usage" ON public.ai_usage_daily FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Structured summaries
ALTER TABLE public.study_summaries
  ADD COLUMN IF NOT EXISTS content jsonb;

-- Stored practice question answers/marking
ALTER TABLE public.practice_questions
  ADD COLUMN IF NOT EXISTS model_answer text,
  ADD COLUMN IF NOT EXISTS marking_points text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS explanation text,
  ADD COLUMN IF NOT EXISTS common_mistake text,
  ADD COLUMN IF NOT EXISTS exam_skill_tested text;

-- Pilot mode + theme lock on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pilot_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS theme_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_theme text;

-- Pilot stats function
CREATE OR REPLACE FUNCTION public.get_pilot_stats(school text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
BEGIN
  WITH pilot_users AS (
    SELECT id FROM public.profiles
    WHERE (school IS NULL OR school_name = school) OR pilot_mode = true
  ),
  active AS (
    SELECT COUNT(DISTINCT ah.user_id) AS active_students
    FROM public.answer_history ah
    JOIN pilot_users pu ON pu.id = ah.user_id
    WHERE ah.created_at > now() - interval '7 days'
  ),
  totals AS (
    SELECT
      COUNT(*)::int AS questions_attempted,
      COALESCE(ROUND(AVG(CASE WHEN ah.is_correct THEN 100 ELSE 0 END)::numeric, 1), 0) AS average_score
    FROM public.answer_history ah
    JOIN pilot_users pu ON pu.id = ah.user_id
  ),
  weakest AS (
    SELECT jsonb_agg(t) AS topics FROM (
      SELECT sp.subject_key, sp.topic_id,
             ROUND((SUM(sp.questions_correct)::numeric / NULLIF(SUM(sp.questions_attempted), 0)) * 100, 1) AS accuracy
      FROM public.student_progress sp
      JOIN pilot_users pu ON pu.id = sp.user_id
      GROUP BY sp.subject_key, sp.topic_id
      HAVING SUM(sp.questions_attempted) >= 3
      ORDER BY accuracy ASC NULLS LAST
      LIMIT 5
    ) t
  ),
  daily AS (
    SELECT jsonb_agg(d) AS rows FROM (
      SELECT date_trunc('day', ah.created_at)::date AS day, COUNT(*)::int AS attempts
      FROM public.answer_history ah
      JOIN pilot_users pu ON pu.id = ah.user_id
      WHERE ah.created_at > now() - interval '14 days'
      GROUP BY 1 ORDER BY 1
    ) d
  )
  SELECT jsonb_build_object(
    'active_students', (SELECT active_students FROM active),
    'questions_attempted', (SELECT questions_attempted FROM totals),
    'average_score', (SELECT average_score FROM totals),
    'weakest_topics', COALESCE((SELECT topics FROM weakest), '[]'::jsonb),
    'daily_activity', COALESCE((SELECT rows FROM daily), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;
