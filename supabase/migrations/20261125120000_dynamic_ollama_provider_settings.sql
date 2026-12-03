ALTER TABLE public.ai_settings
  ADD COLUMN IF NOT EXISTS ollama_mode text NOT NULL DEFAULT 'cloud',
  ADD COLUMN IF NOT EXISTS ollama_base_url text NOT NULL DEFAULT 'https://ollama.com',
  ADD COLUMN IF NOT EXISTS ollama_model text NOT NULL DEFAULT 'llama3.2:latest',
  ADD COLUMN IF NOT EXISTS ollama_temperature numeric NOT NULL DEFAULT 0.2;

ALTER TABLE public.ai_settings
  DROP CONSTRAINT IF EXISTS ai_settings_ollama_mode_check,
  ADD CONSTRAINT ai_settings_ollama_mode_check
    CHECK (ollama_mode IN ('cloud', 'custom')),
  DROP CONSTRAINT IF EXISTS ai_settings_ollama_temperature_check,
  ADD CONSTRAINT ai_settings_ollama_temperature_check
    CHECK (ollama_temperature >= 0 AND ollama_temperature <= 2);

UPDATE public.ai_provider_status
SET enabled = true
WHERE provider = 'ollama';

INSERT INTO public.ai_provider_status (provider, enabled)
VALUES ('ollama', true)
ON CONFLICT (provider) DO UPDATE SET enabled = true;
