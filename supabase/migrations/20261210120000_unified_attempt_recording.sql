ALTER TABLE public.answer_history
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS subject_key text,
  ADD COLUMN IF NOT EXISTS topic_id text,
  ADD COLUMN IF NOT EXISTS subtopic text,
  ADD COLUMN IF NOT EXISTS marks_max integer,
  ADD COLUMN IF NOT EXISTS question_ref text;

ALTER TABLE public.answer_history ALTER COLUMN question_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.practice_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_key text NOT NULL,
  topic_id text NOT NULL,
  subtopic text NOT NULL,
  reset_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, subject_key, topic_id, subtopic)
);
ALTER TABLE public.practice_resets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own practice resets" ON public.practice_resets;
CREATE POLICY "Users read own practice resets" ON public.practice_resets
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users write own practice resets" ON public.practice_resets;
CREATE POLICY "Users write own practice resets" ON public.practice_resets
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.record_attempt(
  p_source text,
  p_question_ref text,
  p_subject_key text,
  p_topic_id text,
  p_subtopic text,
  p_marks_awarded integer,
  p_marks_max integer,
  p_is_correct boolean,
  p_answer text,
  p_feedback jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_max integer := GREATEST(COALESCE(p_marks_max, 0), 0);
  v_awarded integer;
  v_question uuid;
  v_attempted integer;
  v_correct integer;
  v_mastery numeric;
  v_streak integer := 0;
  v_total_xp integer := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_source NOT IN ('practice', 'paper', 'exam', 'assessment') THEN
    RAISE EXCEPTION 'Invalid attempt source';
  END IF;

  v_awarded := LEAST(GREATEST(COALESCE(p_marks_awarded, 0), 0), v_max);
  IF p_question_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    v_question := p_question_ref::uuid;
  ELSE
    v_question := NULL;
  END IF;

  INSERT INTO public.answer_history (
    user_id, question_id, answer_text, is_correct, points_awarded, feedback,
    source, subject_key, topic_id, subtopic, marks_max, question_ref
  ) VALUES (
    v_user, v_question, COALESCE(p_answer, ''), COALESCE(p_is_correct, false),
    v_awarded, COALESCE(p_feedback::text, '{}'), p_source, p_subject_key,
    p_topic_id, p_subtopic, v_max, p_question_ref
  );

  INSERT INTO public.student_progress (
    user_id, subject_key, topic_id, subtopic, questions_attempted,
    questions_correct, last_studied_at, updated_at
  ) VALUES (
    v_user, p_subject_key, p_topic_id, p_subtopic, 1,
    CASE WHEN p_is_correct THEN 1 ELSE 0 END, now(), now()
  )
  ON CONFLICT (user_id, subject_key, topic_id, subtopic)
  DO UPDATE SET
    questions_attempted = public.student_progress.questions_attempted + 1,
    questions_correct = public.student_progress.questions_correct + CASE WHEN p_is_correct THEN 1 ELSE 0 END,
    last_studied_at = now(),
    updated_at = now()
  RETURNING questions_attempted, questions_correct
  INTO v_attempted, v_correct;

  v_mastery := CASE WHEN v_attempted > 0 THEN ROUND(v_correct::numeric * 100 / v_attempted, 0) ELSE 0 END;

  WITH activity_dates AS (
    SELECT tracked_date AS day FROM public.time_tracking WHERE user_id = v_user
    UNION
    SELECT created_at::date FROM public.answer_history WHERE user_id = v_user
  ), ordered AS (
    SELECT day, day - (ROW_NUMBER() OVER (ORDER BY day))::int AS grp
    FROM (SELECT DISTINCT day FROM activity_dates) d
  ), runs AS (
    SELECT COUNT(*)::int AS len, MAX(day) AS last_day
    FROM ordered GROUP BY grp
  )
  SELECT COALESCE(MAX(CASE WHEN last_day >= CURRENT_DATE - 1 THEN len END), 0)
  INTO v_streak
  FROM runs;

  SELECT COALESCE(SUM(points_awarded), 0)
  INTO v_total_xp
  FROM public.answer_history
  WHERE user_id = v_user;

  RETURN jsonb_build_object(
    'xp_gained', v_awarded,
    'total_xp', v_total_xp,
    'streak', v_streak,
    'subtopic_mastery', v_mastery
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_attempt(text,text,text,text,text,integer,integer,boolean,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_attempt(text,text,text,text,text,integer,integer,boolean,text,jsonb) TO authenticated;

-- SQL comments document the server-authoritative attempt contract.
COMMENT ON FUNCTION public.record_attempt(text,text,text,text,text,integer,integer,boolean,text,jsonb)
IS 'Records one marked attempt, clamps XP to marks_max, updates subtopic progress and returns consistent XP/streak/mastery totals.';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS weekday_availability jsonb,
  ADD COLUMN IF NOT EXISTS weekend_availability jsonb,
  ADD COLUMN IF NOT EXISTS session_length integer,
  ADD COLUMN IF NOT EXISTS exam_start_date date;

CREATE OR REPLACE FUNCTION public.replace_timetable(p_entries jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_count integer := 0;
  v_entry jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'Entries must be a JSON array';
  END IF;

  DELETE FROM public.study_timetable WHERE user_id = v_user;
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
  LOOP
    INSERT INTO public.study_timetable (
      user_id, day_of_week, start_time, end_time, subject_key, notes
    ) VALUES (
      v_user,
      GREATEST(0, LEAST(6, (v_entry->>'day_of_week')::integer)),
      (v_entry->>'start_time')::time,
      (v_entry->>'end_time')::time,
      v_entry->>'subject_key',
      NULLIF(v_entry->>'notes','')
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_timetable(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.replace_timetable(jsonb) TO authenticated;

CREATE TABLE IF NOT EXISTS public.video_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handle text UNIQUE NOT NULL,
  channel_id text,
  display_name text NOT NULL,
  subjects text[] NOT NULL DEFAULT '{}',
  priority integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.video_channels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated read video channels" ON public.video_channels;
CREATE POLICY "Authenticated read video channels" ON public.video_channels
  FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.channel_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youtube_id text UNIQUE NOT NULL,
  channel_id uuid REFERENCES public.video_channels(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  published_at timestamptz,
  duration_seconds integer,
  thumbnail_url text,
  is_short boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.channel_videos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated read channel videos" ON public.channel_videos;
CREATE POLICY "Authenticated read channel videos" ON public.channel_videos
  FOR SELECT TO authenticated USING (true);

ALTER TABLE public.subtopic_videos
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS match_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.video_channels(id);

INSERT INTO public.video_channels (handle, display_name, subjects, priority)
VALUES
  ('@cognitoedu', 'Cognito', ARRAY['mathematics','biology','chemistry','physics'], 10),
  ('@igcsestudybuddy', 'IGCSE Study Buddy', ARRAY['biology','chemistry','physics','mathematics'], 20),
  ('@igcsemaths', 'IGCSE Maths', ARRAY['mathematics'], 30)
ON CONFLICT (handle) DO NOTHING;

ALTER TABLE public.syllabus_content_points
  ADD COLUMN IF NOT EXISTS inactive_reason text;

UPDATE public.syllabus_content_points
SET is_active = false,
    inactive_reason = 'Administrative or grading text'
WHERE is_active = true
  AND (
    lower(COALESCE(content_point_text,'')) LIKE '%candidate record card%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%internally moderated%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%moderation%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%grade a candidates%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%grade c candidates%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%grade e candidates%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%statement of results%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%certificate%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%private candidates%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%special learning needs%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%stapled%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%index number%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%total mark%'
    OR lower(COALESCE(content_point_text,'')) LIKE '%individual candidate%'
  );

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
  attempts AS (
    SELECT created_at::date AS day,
           COUNT(*)::int AS questions,
           SUM(CASE WHEN is_correct THEN 1 ELSE 0 END)::int AS correct
    FROM public.answer_history
    WHERE user_id = auth.uid()
    GROUP BY 1
  ),
  tt AS (
    SELECT tracked_date AS day, (SUM(duration_seconds)/60)::int AS minutes
    FROM public.time_tracking
    WHERE user_id = auth.uid()
    GROUP BY tracked_date
  )
  SELECT d.day,
         COALESCE(attempts.questions,0),
         COALESCE(attempts.correct,0),
         COALESCE(tt.minutes,0)
  FROM days d
  LEFT JOIN attempts ON attempts.day = d.day
  LEFT JOIN tt ON tt.day = d.day
  ORDER BY d.day;
$$;

REVOKE ALL ON FUNCTION public.get_activity_series(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_activity_series(int) TO authenticated;
