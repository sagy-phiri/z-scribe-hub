
-- Student mastery per subject/topic/subtopic from attempts + progress
CREATE OR REPLACE FUNCTION public.get_student_mastery(p_user_id uuid, p_subject text DEFAULT NULL)
RETURNS TABLE(subject text, topic text, subtopic text, attempts int, avg_percent numeric, mastery numeric, last_attempt_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    ao.subject,
    ao.topic,
    ao.subtopic,
    COUNT(*)::int AS attempts,
    ROUND(AVG(aa.percent)::numeric, 2) AS avg_percent,
    ROUND(LEAST(AVG(aa.percent) / 100.0, 1.0)::numeric, 3) AS mastery,
    MAX(aa.created_at) AS last_attempt_at
  FROM public.assessment_attempts aa
  JOIN public.assessment_objects ao ON ao.id = aa.assessment_id
  WHERE aa.user_id = p_user_id
    AND (p_subject IS NULL OR ao.subject = p_subject)
  GROUP BY ao.subject, ao.topic, ao.subtopic
  ORDER BY mastery ASC, attempts DESC;
$$;

-- Adaptive next-best assessments: prefer weak subtopics for the user, then unattempted approved assessments there
CREATE OR REPLACE FUNCTION public.get_next_best_assessments(p_user_id uuid, p_subject text DEFAULT NULL, p_limit int DEFAULT 5)
RETURNS TABLE(assessment_id uuid, subject text, topic text, subtopic text, title text, difficulty text, total_marks int, user_mastery numeric, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH mastery AS (
    SELECT ao.subject, ao.topic, ao.subtopic,
           AVG(aa.percent)/100.0 AS m,
           COUNT(*) AS n
    FROM public.assessment_attempts aa
    JOIN public.assessment_objects ao ON ao.id = aa.assessment_id
    WHERE aa.user_id = p_user_id
    GROUP BY ao.subject, ao.topic, ao.subtopic
  ),
  attempted AS (
    SELECT DISTINCT assessment_id FROM public.assessment_attempts WHERE user_id = p_user_id
  ),
  candidates AS (
    SELECT ao.id, ao.subject, ao.topic, ao.subtopic, ao.title, ao.difficulty, ao.total_marks,
           COALESCE(m.m, NULL) AS user_mastery,
           CASE
             WHEN m.m IS NULL THEN 'New subtopic to explore'
             WHEN m.m < 0.5 THEN 'Weak area — reinforce'
             WHEN m.m < 0.75 THEN 'Building mastery'
             ELSE 'Stretch challenge'
           END AS reason,
           CASE
             WHEN m.m IS NULL THEN 60
             WHEN m.m < 0.5 THEN 100 - (m.m * 100)::int
             WHEN m.m < 0.75 THEN 50 - ((m.m - 0.5) * 100)::int
             ELSE 20
           END AS weight
    FROM public.assessment_objects ao
    LEFT JOIN mastery m ON m.subject = ao.subject AND m.topic = ao.topic AND m.subtopic = ao.subtopic
    WHERE ao.status IN ('approved','published')
      AND ao.retired_at IS NULL
      AND (p_subject IS NULL OR ao.subject = p_subject)
      AND ao.id NOT IN (SELECT assessment_id FROM attempted)
  )
  SELECT id, subject, topic, subtopic, title, difficulty, total_marks,
         ROUND(user_mastery::numeric, 3), reason
  FROM candidates
  ORDER BY weight DESC, RANDOM()
  LIMIT p_limit;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_mastery(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_next_best_assessments(uuid, text, int) TO authenticated;
