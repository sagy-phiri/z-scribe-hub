ALTER TABLE public.zscribe_summaries
  ADD COLUMN IF NOT EXISTS pros_cons jsonb NOT NULL DEFAULT '{"enabled": false, "pros": [], "cons": []}'::jsonb;