CREATE OR REPLACE FUNCTION public.get_coverage_heatmap(p_subject text DEFAULT NULL::text)
 RETURNS TABLE(subject text, topic_id text, subtopic text, objectives_count integer, assessments_count integer, approved_count integer, avg_coverage numeric, avg_success_rate numeric, avg_qa_score numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT cp.subject_key, cp.topic_id, cp.subtopic,
    COUNT(DISTINCT cp.id)::int,
    COALESCE(SUM(sc.assessments_count), 0)::int,
    COALESCE(SUM(sc.approved_count), 0)::int,
    ROUND(COALESCE(AVG(sc.coverage_score), 0)::numeric, 3),
    ROUND(COALESCE(AVG(ao.success_rate) FILTER (WHERE ao.attempts_count > 0), 0)::numeric, 3),
    ROUND(COALESCE(AVG(ao.qa_score), 0)::numeric, 3)
  FROM public.syllabus_content_points cp
  LEFT JOIN public.syllabus_coverage sc ON sc.content_point_id = cp.id
  LEFT JOIN public.assessment_objects ao ON ao.content_point_id = cp.id AND ao.retired_at IS NULL
  WHERE cp.is_active AND (p_subject IS NULL OR cp.subject_key = p_subject
    OR (p_subject ILIKE '%physical%' AND cp.subject_key IN ('physics','chemistry')))
  GROUP BY cp.subject_key, cp.topic_id, cp.subtopic
  ORDER BY cp.subject_key, cp.topic_id, cp.subtopic
$function$;