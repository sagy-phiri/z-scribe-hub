ALTER TABLE public.autonomous_engine_state
  ADD COLUMN IF NOT EXISTS current_subject text,
  ADD COLUMN IF NOT EXISTS current_topic text,
  ADD COLUMN IF NOT EXISTS current_subtopic text,
  ADD COLUMN IF NOT EXISTS current_stage text,
  ADD COLUMN IF NOT EXISTS current_prompt text,
  ADD COLUMN IF NOT EXISTS current_output text,
  ADD COLUMN IF NOT EXISTS current_job_id uuid,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_completed_at timestamptz;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.autonomous_engine_state;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;