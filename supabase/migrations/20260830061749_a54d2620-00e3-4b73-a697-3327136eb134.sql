
REVOKE ALL ON FUNCTION public.get_activity_series(int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_subject_progress() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_progress_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_activity_series(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_subject_progress() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_progress_overview() TO authenticated;
