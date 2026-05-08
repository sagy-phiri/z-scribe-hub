ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS why_category text,
  ADD COLUMN IF NOT EXISTS why_statement text,
  ADD COLUMN IF NOT EXISTS vibe_interests text[] NOT NULL DEFAULT '{}'::text[];