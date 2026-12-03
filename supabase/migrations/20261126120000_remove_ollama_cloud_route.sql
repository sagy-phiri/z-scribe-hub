ALTER TABLE public.ai_settings
  ALTER COLUMN ollama_mode SET DEFAULT 'custom',
  ALTER COLUMN ollama_base_url SET DEFAULT 'https://swept-scenic-reassure.ngrok-free.dev';

UPDATE public.ai_settings
SET
  ollama_mode = 'custom',
  ollama_base_url = CASE
    WHEN ollama_base_url IS NULL
      OR btrim(ollama_base_url) = ''
      OR ollama_mode = 'cloud'
      OR lower(ollama_base_url) LIKE 'https://ollama.com%'
    THEN 'https://swept-scenic-reassure.ngrok-free.dev'
    ELSE rtrim(ollama_base_url, '/')
  END;

ALTER TABLE public.ai_settings
  DROP CONSTRAINT IF EXISTS ai_settings_ollama_mode_check,
  ADD CONSTRAINT ai_settings_ollama_mode_check
    CHECK (ollama_mode = 'custom');

UPDATE public.ai_settings AS settings
SET default_provider_priority =
  jsonb_build_array('ollama') ||
  COALESCE((
    SELECT jsonb_agg(provider ORDER BY first_position)
    FROM (
      SELECT provider, MIN(position) AS first_position
      FROM (
        SELECT saved.value AS provider, saved.ordinality AS position
        FROM jsonb_array_elements_text(
          CASE
            WHEN jsonb_typeof(settings.default_provider_priority) = 'array'
            THEN settings.default_provider_priority
            ELSE '[]'::jsonb
          END
        ) WITH ORDINALITY AS saved(value, ordinality)
        WHERE saved.value <> 'ollama'

        UNION ALL

        SELECT defaults.value AS provider, 100000 + defaults.ordinality AS position
        FROM jsonb_array_elements_text(
          '["groq","gemini","openrouter","mistral","deepseek","qwen","together","fireworks","cerebras","huggingface","openai","nvidia","cohere","replicate_text","lovable"]'::jsonb
        ) WITH ORDINALITY AS defaults(value, ordinality)
      ) AS candidates
      GROUP BY provider
    ) AS ordered
  ), '[]'::jsonb);
