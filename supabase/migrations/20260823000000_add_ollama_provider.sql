-- Register Ollama without changing existing provider settings or turning it on
-- before its HTTPS tunnel has been configured as an Edge Function secret.
INSERT INTO public.ai_provider_status (provider, enabled)
VALUES ('ollama', false)
ON CONFLICT (provider) DO NOTHING;

-- Add Ollama first only when an administrator has not already added it.
-- This preserves any custom ordering currently stored in production.
UPDATE public.ai_settings
SET default_provider_priority = jsonb_build_array('ollama') || default_provider_priority
WHERE id = 1
  AND NOT (default_provider_priority ? 'ollama');
