REVOKE ALL ON FUNCTION public.enqueue_question_jobs(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_question_jobs(text, integer) TO service_role;