
-- Phase 5: coverage heatmap + examiner reports RPCs

CREATE OR REPLACE FUNCTION public.get_coverage_heatmap(p_subject text DEFAULT NULL)
RETURNS TABLE(
  subject text,
  topic_id text,
  subtopic text,
  objectives_count int,
  assessments_count int,
  approved_count int,
  avg_coverage numeric,
  avg_success_rate numeric,
  avg_qa_score numeric
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    cp.subject_key AS subject,
    cp.topic_id,
    cp.subtopic,
    COUNT(DISTINCT cp.id)::int AS objectives_count,
    COALESCE(SUM(sc.assessments_count), 0)::int AS assessments_count,
    COALESCE(SUM(sc.approved_count), 0)::int AS approved_count,
    ROUND(COALESCE(AVG(sc.coverage_score), 0)::numeric, 3) AS avg_coverage,
    ROUND(COALESCE(AVG(ao.success_rate) FILTER (WHERE ao.attempts_count > 0), 0)::numeric, 3) AS avg_success_rate,
    ROUND(COALESCE(AVG(ao.qa_score), 0)::numeric, 3) AS avg_qa_score
  FROM public.syllabus_content_points cp
  LEFT JOIN public.syllabus_coverage sc ON sc.content_point_id = cp.id
  LEFT JOIN public.assessment_objects ao ON ao.content_point_id = cp.id AND ao.retired_at IS NULL
  WHERE (p_subject IS NULL OR cp.subject_key = p_subject)
  GROUP BY cp.subject_key, cp.topic_id, cp.subtopic
  ORDER BY cp.subject_key, cp.topic_id, cp.subtopic
$$;

CREATE OR REPLACE FUNCTION public.get_examiner_report(p_subject text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'subject', p_subject,
    'total_objectives', (SELECT COUNT(*) FROM public.syllabus_content_points WHERE p_subject IS NULL OR subject_key = p_subject),
    'covered_objectives', (
      SELECT COUNT(DISTINCT sc.content_point_id) FROM public.syllabus_coverage sc
      JOIN public.syllabus_content_points cp ON cp.id = sc.content_point_id
      WHERE (p_subject IS NULL OR cp.subject_key = p_subject) AND sc.approved_count > 0
    ),
    'assessments_total', (SELECT COUNT(*) FROM public.assessment_objects WHERE p_subject IS NULL OR subject = p_subject),
    'assessments_approved', (SELECT COUNT(*) FROM public.assessment_objects WHERE (p_subject IS NULL OR subject = p_subject) AND status IN ('approved','published') AND retired_at IS NULL),
    'assessments_needs_revision', (SELECT COUNT(*) FROM public.assessment_objects WHERE (p_subject IS NULL OR subject = p_subject) AND status = 'needs_revision'),
    'assessments_retired', (SELECT COUNT(*) FROM public.assessment_objects WHERE (p_subject IS NULL OR subject = p_subject) AND retired_at IS NOT NULL),
    'avg_qa_score', (SELECT ROUND(COALESCE(AVG(qa_score),0)::numeric,3) FROM public.assessment_objects WHERE (p_subject IS NULL OR subject = p_subject) AND qa_score IS NOT NULL),
    'avg_success_rate', (SELECT ROUND(COALESCE(AVG(success_rate),0)::numeric,3) FROM public.assessment_objects WHERE (p_subject IS NULL OR subject = p_subject) AND attempts_count > 0),
    'total_attempts', (SELECT COUNT(*) FROM public.assessment_attempts aa JOIN public.assessment_objects ao ON ao.id = aa.assessment_id WHERE p_subject IS NULL OR ao.subject = p_subject),
    'hardest_subtopics', (
      SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT ao.topic, ao.subtopic, ROUND(AVG(ao.success_rate)::numeric,3) AS success_rate, SUM(ao.attempts_count)::int AS attempts
        FROM public.assessment_objects ao
        WHERE (p_subject IS NULL OR ao.subject = p_subject) AND ao.attempts_count >= 3 AND ao.retired_at IS NULL
        GROUP BY ao.topic, ao.subtopic
        HAVING AVG(ao.success_rate) < 0.5
        ORDER BY AVG(ao.success_rate) ASC
        LIMIT 8
      ) t
    ),
    'weakest_coverage', (
      SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT cp.topic_id, cp.subtopic, COALESCE(sc.coverage_score, 0) AS coverage, COALESCE(sc.approved_count, 0) AS approved
        FROM public.syllabus_content_points cp
        LEFT JOIN public.syllabus_coverage sc ON sc.content_point_id = cp.id
        WHERE (p_subject IS NULL OR cp.subject_key = p_subject)
        ORDER BY COALESCE(sc.coverage_score, 0) ASC, COALESCE(sc.approved_count, 0) ASC
        LIMIT 10
      ) t
    ),
    'generated_at', now()
  ) INTO result;
  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_coverage_heatmap(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_examiner_report(text) TO authenticated, service_role;
