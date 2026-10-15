-- Generate missing question figures on a schedule, without requiring the
-- Visuals Studio page to stay open. Store the service-role key in Vault as
-- `image_autogeneration_service_role_key` before enabling this job.
-- Provision it from the Supabase SQL Editor with:
-- SELECT vault.create_secret('<service_role_key>', 'image_autogeneration_service_role_key', 'Image generation scheduler');
-- Never commit the actual service-role key.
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
              WHERE name = 'image_autogeneration_service_role_key'
            ),
            'apikey', (
              SELECT decrypted_secret
              FROM vault.decrypted_secrets
              WHERE name = 'image_autogeneration_service_role_key'
            )
          ),
          body := '{"batchMissingFigures":true,"limit":10}'::jsonb,
          timeout_milliseconds := 60000
        )
        WHERE EXISTS (
          SELECT 1
          FROM vault.decrypted_secrets
          WHERE name = 'image_autogeneration_service_role_key'
        );
      $cron$
    );
  END IF;
END
$$;
