-- Recreate the scheduled requests with pg_net's actual function schema.
DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname IN (
      'zscribe-autonomous-orchestrator',
      'zscribe-missing-figure-generation'
    )
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'zscribe-autonomous-orchestrator',
    '*/5 * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://zcywcskomwhuqtmfvwmf.supabase.co/functions/v1/autonomous-orchestrator',
        headers := '{"Content-Type":"application/json"}'::jsonb,
        body := '{}'::jsonb
      );
    $cron$
  );

  PERFORM cron.schedule(
    'zscribe-missing-figure-generation',
    '*/15 * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://zcywcskomwhuqtmfvwmf.supabase.co/functions/v1/generate-diagram',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'email_queue_service_role_key'
          ),
          'apikey', (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'email_queue_service_role_key'
          )
        ),
        body := '{"batchMissingFigures":true,"limit":10}'::jsonb,
        timeout_milliseconds := 60000
      )
      WHERE EXISTS (
        SELECT 1
        FROM vault.decrypted_secrets
        WHERE name = 'email_queue_service_role_key'
      );
    $cron$
  );
END
$$;
