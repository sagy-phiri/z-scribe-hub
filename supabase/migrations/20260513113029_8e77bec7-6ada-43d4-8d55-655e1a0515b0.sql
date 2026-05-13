CREATE TABLE IF NOT EXISTS public.diagram_images (
  id uuid primary key default gen_random_uuid(),
  prompt_hash text not null unique,
  prompt text not null,
  image_url text not null,
  created_at timestamptz not null default now()
);

ALTER TABLE public.diagram_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "diagrams readable by all" ON public.diagram_images FOR SELECT USING (true);

CREATE INDEX IF NOT EXISTS diagram_images_hash_idx ON public.diagram_images(prompt_hash);