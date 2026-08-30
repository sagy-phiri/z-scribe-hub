
-- Daily activity series
CREATE OR REPLACE FUNCTION public.get_activity_series(p_days int DEFAULT 14)
RETURNS TABLE(day date, questions int, correct int, minutes int)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH days AS (
    SELECT (CURRENT_DATE - offs)::date AS day
    FROM generate_series(0, GREATEST(COALESCE(p_days,14),1) - 1) AS offs
  ),
  att AS (
    SELECT created_at::date AS day,
           COUNT(*)::int AS questions,
           SUM(CASE WHEN percent >= 50 THEN 1 ELSE 0 END)::int AS correct
    FROM public.assessment_attempts
    WHERE user_id = auth.uid()
    GROUP BY 1
  ),
  tt AS (
    SELECT tracked_date AS day, (SUM(duration_seconds)/60)::int AS minutes
    FROM public.time_tracking
    WHERE user_id = auth.uid()
    GROUP BY 1
  )
  SELECT d.day,
         COALESCE(att.questions,0),
         COALESCE(att.correct,0),
         COALESCE(tt.minutes,0)
  FROM days d
  LEFT JOIN att ON att.day = d.day
  LEFT JOIN tt ON tt.day = d.day
  ORDER BY d.day;
$$;

-- Per subject progress
CREATE OR REPLACE FUNCTION public.get_subject_progress()
RETURNS TABLE(
  subject_key text,
  questions_attempted int,
  questions_correct int,
  accuracy numeric,
  subtopics_covered int,
  summaries_read int,
  minutes_studied int,
  last_studied_at timestamptz,
  accuracy_recent numeric,
  accuracy_previous numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH sp AS (
    SELECT subject_key,
           SUM(questions_attempted)::int AS qa,
           SUM(questions_correct)::int AS qc,
           COUNT(DISTINCT subtopic)::int AS subs,
           SUM(summaries_read)::int AS sr,
           MAX(last_studied_at) AS last_at
    FROM public.student_progress
    WHERE user_id = auth.uid()
    GROUP BY subject_key
  ),
  tt AS (
    SELECT subject_key, (SUM(duration_seconds)/60)::int AS minutes
    FROM public.time_tracking
    WHERE user_id = auth.uid()
    GROUP BY subject_key
  ),
  ao AS (
    SELECT lower(o.subject) AS subject_key,
           AVG(CASE WHEN a.created_at >= now() - interval '7 days' THEN a.percent END) AS recent,
           AVG(CASE WHEN a.created_at >= now() - interval '14 days'
                     AND a.created_at < now() - interval '7 days' THEN a.percent END) AS prev
    FROM public.assessment_attempts a
    JOIN public.assessment_objects o ON o.id = a.assessment_id
    WHERE a.user_id = auth.uid()
    GROUP BY 1
  )
  SELECT COALESCE(sp.subject_key, tt.subject_key, ao.subject_key) AS subject_key,
         COALESCE(sp.qa,0),
         COALESCE(sp.qc,0),
         CASE WHEN COALESCE(sp.qa,0) > 0
              THEN ROUND(sp.qc::numeric * 100 / sp.qa, 0) ELSE 0 END,
         COALESCE(sp.subs,0),
         COALESCE(sp.sr,0),
         COALESCE(tt.minutes,0),
         sp.last_at,
         ROUND(COALESCE(ao.recent,0)::numeric, 0),
         ROUND(COALESCE(ao.prev,0)::numeric, 0)
  FROM sp
  FULL JOIN tt ON tt.subject_key = sp.subject_key
  FULL JOIN ao ON ao.subject_key = COALESCE(sp.subject_key, tt.subject_key)
  ORDER BY 4 DESC NULLS LAST;
$$;

-- Overall snapshot
CREATE OR REPLACE FUNCTION public.get_progress_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qa int := 0; v_qc int := 0; v_subs int := 0;
  v_minutes int := 0; v_minutes_7d int := 0; v_minutes_prev int := 0;
  v_q7 int := 0; v_qprev int := 0;
  v_acc numeric := 0; v_assess_avg numeric := 0;
  v_streak int := 0; v_longest int := 0;
  v_readiness int := 0;
BEGIN
  SELECT COALESCE(SUM(questions_attempted),0), COALESCE(SUM(questions_correct),0),
         COUNT(DISTINCT subject_key || '|' || subtopic)
    INTO v_qa, v_qc, v_subs
  FROM public.student_progress WHERE user_id = auth.uid();

  SELECT COALESCE(SUM(duration_seconds)/60,0),
         COALESCE(SUM(CASE WHEN tracked_date >= CURRENT_DATE - 6 THEN duration_seconds END)/60,0),
         COALESCE(SUM(CASE WHEN tracked_date >= CURRENT_DATE - 13 AND tracked_date < CURRENT_DATE - 6 THEN duration_seconds END)/60,0)
    INTO v_minutes, v_minutes_7d, v_minutes_prev
  FROM public.time_tracking WHERE user_id = auth.uid();

  SELECT COALESCE(COUNT(*) FILTER (WHERE created_at >= now() - interval '7 days'),0),
         COALESCE(COUNT(*) FILTER (WHERE created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days'),0),
         COALESCE(AVG(percent),0)
    INTO v_q7, v_qprev, v_assess_avg
  FROM public.assessment_attempts WHERE user_id = auth.uid();

  IF v_qa > 0 THEN v_acc := ROUND(v_qc::numeric * 100 / v_qa, 0); END IF;

  -- streaks from any activity day
  WITH d AS (
    SELECT DISTINCT day FROM (
      SELECT tracked_date AS day FROM public.time_tracking WHERE user_id = auth.uid()
      UNION SELECT created_at::date FROM public.assessment_attempts WHERE user_id = auth.uid()
      UNION SELECT last_studied_at::date FROM public.student_progress WHERE user_id = auth.uid() AND last_studied_at IS NOT NULL
    ) x WHERE day IS NOT NULL
  ),
  g AS (SELECT day, day - (ROW_NUMBER() OVER (ORDER BY day))::int AS grp FROM d),
  runs AS (SELECT grp, COUNT(*)::int AS len, MAX(day) AS last_day FROM g GROUP BY grp)
  SELECT COALESCE(MAX(len),0),
         COALESCE(MAX(CASE WHEN last_day >= CURRENT_DATE - 1 THEN len END),0)
    INTO v_longest, v_streak
  FROM runs;

  -- readiness: 55% accuracy signal, 25% coverage breadth, 20% consistency
  v_readiness := LEAST(100, ROUND(
      (CASE WHEN v_qa >= 5 THEN GREATEST(v_acc, v_assess_avg) ELSE v_acc END) * 0.55
    + LEAST(v_subs, 40)::numeric / 40 * 100 * 0.25
    + LEAST(v_streak, 7)::numeric / 7 * 100 * 0.20
  ))::int;

  RETURN jsonb_build_object(
    'questions_attempted', v_qa,
    'questions_correct', v_qc,
    'accuracy', v_acc,
    'assessment_average', ROUND(v_assess_avg, 0),
    'subtopics_touched', v_subs,
    'minutes_studied', v_minutes,
    'minutes_7d', v_minutes_7d,
    'minutes_prev_7d', v_minutes_prev,
    'questions_7d', v_q7,
    'questions_prev_7d', v_qprev,
    'current_streak', v_streak,
    'longest_streak', v_longest,
    'readiness', v_readiness,
    'readiness_band', CASE WHEN v_readiness >= 80 THEN 'Exam ready'
                           WHEN v_readiness >= 60 THEN 'On track'
                           WHEN v_readiness >= 35 THEN 'Building up'
                           ELSE 'Getting started' END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_activity_series(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_subject_progress() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_progress_overview() TO authenticated;
