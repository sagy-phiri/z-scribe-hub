UPDATE public.ai_settings
SET default_provider_priority = '[
  "groq",
  "gemini",
  "cohere",
  "openrouter",
  "lovable",
  "ollama",
  "nvidia",
  "huggingface",
  "qwen",
  "together",
  "mistral",
  "deepseek",
  "openai",
  "cerebras",
  "fireworks",
  "replicate_text",
  "gemini_billing"
]'::jsonb
WHERE id = 1;
