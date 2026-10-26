CREATE OR REPLACE VIEW public.question_objective_coverage WITH (security_invoker = true) AS
SELECT cp.id AS content_point_id, cp.subject_key, cp.topic_id, cp.subtopic,
 GREATEST(COALESCE(cp.coverage_target,3),1)::int AS target_count,
 count(q.id) FILTER (WHERE ao.status IN ('approved','published') AND ao.retired_at IS NULL)::int AS questions_count,
 count(q.id) FILTER (WHERE ao.status IN ('approved','published','pending_qa') AND ao.retired_at IS NULL)::int AS reserved_count,
 count(DISTINCT ao.id) FILTER (WHERE ao.retired_at IS NULL)::int AS assessments_count,
 count(DISTINCT ao.id) FILTER (WHERE ao.status IN ('approved','published') AND ao.retired_at IS NULL)::int AS approved_count
FROM public.syllabus_content_points cp
LEFT JOIN public.assessment_objects ao ON ao.content_point_id=cp.id
LEFT JOIN public.assessment_questions q ON q.assessment_id=ao.id
WHERE cp.is_active GROUP BY cp.id;
GRANT SELECT ON public.question_objective_coverage TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.get_question_heatmap(p_subject text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT COALESCE(jsonb_agg(r ORDER BY r.subject,r.topic_id,r.subtopic),'[]'::jsonb) FROM (
 SELECT subject_key AS subject,topic_id,subtopic,count(*)::int AS objectives_count,
 sum(assessments_count)::int AS assessments_count,sum(approved_count)::int AS approved_count,
 sum(questions_count)::int AS questions_count,sum(target_count)::int AS target_count,
 round(avg(least(questions_count::numeric/target_count,1)),3) AS avg_coverage
 FROM public.question_objective_coverage WHERE p_subject IS NULL OR subject_key=p_subject
 GROUP BY subject_key,topic_id,subtopic) r;
$$;
REVOKE ALL ON FUNCTION public.get_question_heatmap(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_question_heatmap(text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.enqueue_assessment_jobs(p_subject text DEFAULT NULL,p_topic text DEFAULT NULL,p_limit int DEFAULT 6)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n int;
BEGIN
 IF auth.role() <> 'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 PERFORM pg_advisory_xact_lock(8261026);
 WITH candidates AS (
 SELECT c.*, row_number() OVER (PARTITION BY subject_key,topic_id ORDER BY questions_count::numeric/target_count,subtopic,content_point_id) AS topic_rank
 FROM public.question_objective_coverage c
 WHERE reserved_count < target_count AND (p_subject IS NULL OR subject_key=p_subject)
 AND (p_topic IS NULL OR topic_id=p_topic)
 AND NOT EXISTS (SELECT 1 FROM public.question_generation_jobs j WHERE j.content_point_id=c.content_point_id AND j.status IN ('pending','running','processing','retry'))
 ), ranked AS (
 SELECT c.*,row_number() OVER (PARTITION BY subject_key ORDER BY topic_rank,questions_count::numeric/target_count,topic_id) AS subject_rank FROM candidates c
 ), inserted AS (
 INSERT INTO public.question_generation_jobs(content_point_id,subject,topic,subtopic,target_count,stage,status,job_kind,priority)
 SELECT content_point_id,subject_key,topic_id,subtopic,target_count-reserved_count,'blueprint','pending','question',100-LEAST(questions_count*10,90)
 FROM ranked ORDER BY subject_rank,topic_rank,questions_count::numeric/target_count,subject_key LIMIT GREATEST(1,LEAST(p_limit,30)) RETURNING 1)
 SELECT count(*) INTO n FROM inserted;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_assessment_jobs(text,text,int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_assessment_jobs(text,text,int) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_assessment_job(p_subject text DEFAULT NULL,p_topic text DEFAULT NULL)
RETURNS SETOF public.question_generation_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE last_subject text; last_topic text; selected_id uuid;
BEGIN
 IF auth.role() <> 'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT current_subject,current_topic INTO last_subject,last_topic FROM public.autonomous_engine_state WHERE id=1 FOR UPDATE;
 UPDATE public.question_generation_jobs SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END,last_error='Previous worker timed out'
 WHERE status IN ('running','processing') AND stage IN ('blueprint','assess','qa') AND last_run_at < now()-interval '10 minutes';
 IF EXISTS (SELECT 1 FROM public.question_generation_jobs WHERE status IN ('running','processing') AND stage IN ('blueprint','assess','qa')) THEN RETURN; END IF;
 UPDATE public.question_generation_jobs j SET status='done',completed_at=now(),last_error=NULL
 FROM public.question_objective_coverage c WHERE c.content_point_id=j.content_point_id AND j.status='pending' AND j.stage IN ('blueprint','assess') AND c.reserved_count>=c.target_count;
 SELECT j.id INTO selected_id FROM public.question_generation_jobs j
 WHERE j.status='pending' AND j.stage IN ('blueprint','assess','qa')
 AND (p_subject IS NULL OR j.subject=p_subject) AND (p_topic IS NULL OR j.topic=p_topic)
 ORDER BY (j.stage='qa') DESC,(j.subject IS DISTINCT FROM last_subject) DESC,(j.topic IS DISTINCT FROM last_topic) DESC,j.priority DESC,j.created_at
 LIMIT 1 FOR UPDATE SKIP LOCKED;
 RETURN QUERY UPDATE public.question_generation_jobs SET status='running',attempts=COALESCE(attempts,0)+1,last_run_at=now() WHERE id=selected_id RETURNING *;
END $$;
REVOKE ALL ON FUNCTION public.claim_assessment_job(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_assessment_job(text,text) TO service_role;
CREATE INDEX IF NOT EXISTS assessment_questions_assessment_lookup ON public.assessment_questions(assessment_id);
CREATE INDEX IF NOT EXISTS assessment_object_content_status ON public.assessment_objects(content_point_id,status) WHERE retired_at IS NULL;
CREATE INDEX IF NOT EXISTS assessment_pending_rotation ON public.question_generation_jobs(subject,topic,priority DESC,created_at) WHERE status='pending' AND stage IN ('blueprint','assess','qa');