CREATE INDEX IF NOT EXISTS idx_qgj_status_created ON public.question_generation_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS idx_qgj_cp_status ON public.question_generation_jobs (content_point_id, status);
CREATE INDEX IF NOT EXISTS idx_scp_subject_active ON public.syllabus_content_points (subject_key, is_active);
CREATE INDEX IF NOT EXISTS idx_scov_cp ON public.syllabus_coverage (content_point_id);