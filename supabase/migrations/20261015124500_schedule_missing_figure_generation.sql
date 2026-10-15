-- Generate missing question figures on a schedule, without requiring the
-- Visuals Studio page to stay open. Reuse the service-role key already stored
-- in Vault for the email queue as `email_queue_service_role_key`.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'zscribe-missing-figure-generation'
  ) THEN
    PERFORM cron.schedule(
      'zscribe-missing-figure-generation',
      '*/15 * * * *',
      $cron$
        SELECT extensions.http_post(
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
  END IF;
END
$$;
