ALTER TABLE public.question_generation_jobs
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_by text,
  ADD COLUMN IF NOT EXISTS quality_score numeric,
  ADD COLUMN IF NOT EXISTS job_kind text NOT NULL DEFAULT 'question';

UPDATE public.question_generation_jobs SET job_kind = 'assessment' WHERE job_kind = 'question' AND stage IN ('blueprint','assess','qa');

CREATE INDEX IF NOT EXISTS idx_qgj_kind_status ON public.question_generation_jobs(job_kind, status, priority, created_at);
CREATE INDEX IF NOT EXISTS idx_qgj_subject_lower ON public.question_generation_jobs(lower(subject));

ALTER TABLE public.question_generation_rejections
  ADD COLUMN IF NOT EXISTS job_id uuid,
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS syllabus_point_id uuid,
  ADD COLUMN IF NOT EXISTS failure_stage text,
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS model text,
  ADD COLUMN IF NOT EXISTS attempt integer,
  ADD COLUMN IF NOT EXISTS quality_score numeric;

ALTER TABLE public.question_generation_runs
  ADD COLUMN IF NOT EXISTS job_id uuid,
  ADD COLUMN IF NOT EXISTS syllabus_point_id uuid,
  ADD COLUMN IF NOT EXISTS duration_ms integer,
  ADD COLUMN IF NOT EXISTS quality_score numeric,
  ADD COLUMN IF NOT EXISTS validation_status text,
  ADD COLUMN IF NOT EXISTS attempt integer;

ALTER TABLE public.autonomous_engine_state
  ADD COLUMN IF NOT EXISTS worker_status text NOT NULL DEFAULT 'idle',
  ADD COLUMN IF NOT EXISTS worker_message text,
  ADD COLUMN IF NOT EXISTS current_job jsonb,
  ADD COLUMN IF NOT EXISTS ollama_ok boolean,
  ADD COLUMN IF NOT EXISTS ollama_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS concurrency integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS quality_threshold integer NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS stale_minutes integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 3;

CREATE OR REPLACE FUNCTION public.claim_question_jobs(p_limit integer DEFAULT 1, p_worker text DEFAULT 'question-worker')
RETURNS SETOF public.question_generation_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stale integer;
  v_max integer;
BEGIN
  SELECT COALESCE(stale_minutes, 10), COALESCE(max_attempts, 3)
    INTO v_stale, v_max
    FROM public.autonomous_engine_state WHERE id = 1;
  v_stale := COALESCE(v_stale, 10);
  v_max := COALESCE(v_max, 3);

  -- Crash recovery: anything claimed too long ago goes back to the queue.
  UPDATE public.question_generation_jobs
     SET status = CASE WHEN COALESCE(attempts,0) >= v_max THEN 'failed' ELSE 'retry' END,
         claimed_at = NULL,
         last_error = COALESCE(last_error, 'worker timed out, job requeued')
   WHERE job_kind = 'question'
     AND status = 'processing'
     AND COALESCE(claimed_at, last_run_at, created_at) < now() - make_interval(mins => v_stale);

  RETURN QUERY
  WITH elig AS (
    SELECT j.id, j.priority, j.created_at, lower(j.subject) AS skey,
           row_number() OVER (PARTITION BY lower(j.subject) ORDER BY j.priority ASC, j.created_at ASC) AS rn
      FROM public.question_generation_jobs j
     WHERE j.job_kind = 'question'
       AND j.status IN ('pending','retry')
       AND COALESCE(j.attempts,0) < v_max
  ), fairness AS (
    SELECT lower(subject) AS skey, count(*) AS done_count
      FROM public.question_generation_jobs
     WHERE job_kind = 'question' AND status = 'done'
     GROUP BY 1
  ), picked AS (
    SELECT e.id
      FROM elig e
      LEFT JOIN fairness f ON f.skey = e.skey
     WHERE e.rn = 1
     ORDER BY COALESCE(f.done_count, 0) ASC, e.priority ASC, e.created_at ASC
     LIMIT GREATEST(COALESCE(p_limit,1), 1)
  )
  UPDATE public.question_generation_jobs q
     SET status = 'processing',
         claimed_at = now(),
         claimed_by = p_worker,
         attempts = COALESCE(q.attempts,0) + 1,
         last_run_at = now()
   WHERE q.id IN (SELECT id FROM picked)
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_question_jobs(integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_question_jobs(integer, text) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_question_jobs(p_subject text DEFAULT NULL, p_limit integer DEFAULT 50)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count integer;
BEGIN
  WITH candidates AS (
    SELECT cp.id, cp.subject_key, cp.topic_id, cp.subtopic, cp.coverage_target,
           (SELECT count(*) FROM public.zscribe_questions z
             WHERE z.syllabus_content_point_id = cp.id
               AND z.status IN ('needs_review','approved','published')) AS have
      FROM public.syllabus_content_points cp
     WHERE cp.is_active = true
       AND (p_subject IS NULL OR lower(cp.subject_key) = lower(p_subject))
       AND NOT EXISTS (
         SELECT 1 FROM public.question_generation_jobs j
          WHERE j.content_point_id = cp.id
            AND j.job_kind = 'question'
            AND j.status IN ('pending','processing','retry')
       )
  ), needy AS (
    SELECT * FROM candidates WHERE have < GREATEST(COALESCE(coverage_target,3), 1)
     ORDER BY have ASC, random()
     LIMIT GREATEST(COALESCE(p_limit,50), 1)
  ), ins AS (
    INSERT INTO public.question_generation_jobs
      (content_point_id, subject, topic, subtopic, target_count, stage, status, job_kind, priority)
    SELECT id, subject_key, topic_id, subtopic, 1, 'generate', 'pending', 'question',
           GREATEST(1, 50 - (have * 10))
      FROM needy
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM ins;
  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_question_jobs(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_question_jobs(text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.get_engine_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.is_super_admin(auth.uid()) AND NOT public.has_permission(auth.uid(), 'questions') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT jsonb_build_object(
    'state', (SELECT to_jsonb(s) FROM public.autonomous_engine_state s WHERE s.id = 1),
    'queue', (
      SELECT COALESCE(jsonb_object_agg(status, n), '{}'::jsonb) FROM (
        SELECT status, count(*) AS n FROM public.question_generation_jobs
         WHERE job_kind = 'question' GROUP BY status
      ) q
    ),
    'by_subject', (
      SELECT COALESCE(jsonb_agg(t ORDER BY t.subject), '[]'::jsonb) FROM (
        SELECT lower(subject) AS subject,
               count(*) FILTER (WHERE status IN ('pending','retry')) AS pending,
               count(*) FILTER (WHERE status = 'processing') AS processing,
               count(*) FILTER (WHERE status = 'done') AS completed,
               count(*) FILTER (WHERE status = 'failed') AS failed
          FROM public.question_generation_jobs
         WHERE job_kind = 'question'
         GROUP BY 1
      ) t
    ),
    'questions_by_subject', (
      SELECT COALESCE(jsonb_agg(t ORDER BY t.subject), '[]'::jsonb) FROM (
        SELECT lower(subject) AS subject, count(*) AS questions
          FROM public.zscribe_questions GROUP BY 1
      ) t
    ),
    'recent_runs', (
      SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT id, subject, topic, subtopic, provider, model, status, generated_count,
               rejected_count, quality_score, validation_status, duration_ms, created_at
          FROM public.question_generation_runs
         ORDER BY created_at DESC LIMIT 15
      ) t
    ),
    'recent_rejections', (
      SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT id, subject, reason, failure_stage, provider, model, attempt, created_at
          FROM public.question_generation_rejections
         ORDER BY created_at DESC LIMIT 15
      ) t
    ),
    'generated_at', now()
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_engine_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_engine_stats() TO authenticated, service_role;