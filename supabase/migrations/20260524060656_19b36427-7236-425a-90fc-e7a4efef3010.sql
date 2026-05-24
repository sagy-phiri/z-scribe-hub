ALTER TABLE public.zscribe_questions
  ADD COLUMN IF NOT EXISTS question_format text NOT NULL DEFAULT 'single',
  ADD COLUMN IF NOT EXISTS question_stem text,
  ADD COLUMN IF NOT EXISTS question_parts jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS stem_visual_type text,
  ADD COLUMN IF NOT EXISTS stem_visual_svg text,
  ADD COLUMN IF NOT EXISTS stem_visual_image_url text,
  ADD COLUMN IF NOT EXISTS stem_table jsonb;