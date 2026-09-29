ALTER TABLE public.batch_generation_items
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_batch_summary_dispatch
  ON public.batch_generation_items (item_type, status, created_at)
  WHERE item_type = 'summary';