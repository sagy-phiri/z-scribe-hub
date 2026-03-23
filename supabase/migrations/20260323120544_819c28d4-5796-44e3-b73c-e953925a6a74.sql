
-- Function to upsert student progress
CREATE OR REPLACE FUNCTION public.upsert_student_progress(
  p_user_id UUID,
  p_subject_key TEXT,
  p_topic_id TEXT,
  p_subtopic TEXT,
  p_correct BOOLEAN
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO public.student_progress (user_id, subject_key, topic_id, subtopic, questions_attempted, questions_correct, last_studied_at, updated_at)
  VALUES (p_user_id, p_subject_key, p_topic_id, p_subtopic, 1, CASE WHEN p_correct THEN 1 ELSE 0 END, now(), now())
  ON CONFLICT (user_id, subject_key, topic_id, subtopic)
  DO UPDATE SET
    questions_attempted = student_progress.questions_attempted + 1,
    questions_correct = student_progress.questions_correct + CASE WHEN p_correct THEN 1 ELSE 0 END,
    last_studied_at = now(),
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function to mark summary as read
CREATE OR REPLACE FUNCTION public.mark_summary_read(
  p_user_id UUID,
  p_subject_key TEXT,
  p_topic_id TEXT,
  p_subtopic TEXT
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO public.student_progress (user_id, subject_key, topic_id, subtopic, summaries_read, last_studied_at, updated_at)
  VALUES (p_user_id, p_subject_key, p_topic_id, p_subtopic, 1, now(), now())
  ON CONFLICT (user_id, subject_key, topic_id, subtopic)
  DO UPDATE SET
    summaries_read = student_progress.summaries_read + 1,
    last_studied_at = now(),
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
