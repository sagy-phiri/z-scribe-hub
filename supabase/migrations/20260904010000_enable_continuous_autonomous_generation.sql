-- Persist the subject selected by the examiner and keep the autonomous engine
-- ticking in the background, even when the admin browser is closed.
ALTER TABLE public.autonomous_engine_state
  ADD COLUMN IF NOT EXISTS autonomous_subject_key text,
  ADD COLUMN IF NOT EXISTS continuous_generation boolean NOT NULL DEFAULT true;

UPDATE public.autonomous_engine_state
SET autonomous_subject_key = 'biology'
WHERE id = 1 AND autonomous_subject_key IS NULL;

UPDATE public.autonomous_engine_state
SET continuous_generation = true
WHERE id = 1;

-- pg_cron and pg_net are enabled by the existing email infrastructure migration.
-- The Edge Function has verify_jwt=false and performs its own engine-state check.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'zscribe-autonomous-orchestrator'
  ) THEN
    PERFORM cron.schedule(
      'zscribe-autonomous-orchestrator',
      '*/5 * * * *',
      $cron$SELECT extensions.http_post(
        url := 'https://zcywcskomwhuqtmfvwmf.supabase.co/functions/v1/autonomous-orchestrator',
        headers := '{"Content-Type":"application/json"}'::jsonb,
        body := '{}'::jsonb
      );$cron$
    );
  END IF;
END
$$;