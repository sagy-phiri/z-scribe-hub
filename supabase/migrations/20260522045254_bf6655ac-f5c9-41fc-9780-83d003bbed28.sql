
-- Add missing columns on diagram_images
ALTER TABLE public.diagram_images
  ADD COLUMN IF NOT EXISTS svg_code TEXT,
  ADD COLUMN IF NOT EXISTS provider TEXT,
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS topic TEXT,
  ADD COLUMN IF NOT EXISTS subtopic TEXT,
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Unique index on prompt_hash so upsert(onConflict prompt_hash) works
CREATE UNIQUE INDEX IF NOT EXISTS diagram_images_prompt_hash_key
  ON public.diagram_images(prompt_hash);

-- Storage bucket for generated SVGs (public read)
INSERT INTO storage.buckets (id, name, public)
VALUES ('diagram-images', 'diagram-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Public read; admin/service writes
DO $$ BEGIN
  CREATE POLICY "Diagram images public read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'diagram-images');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Diagram images admin write"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'diagram-images' AND (auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin'::app_role)));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Diagram images admin update"
    ON storage.objects FOR UPDATE
    USING (bucket_id = 'diagram-images' AND (auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin'::app_role)));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
