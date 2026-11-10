ALTER TABLE public.zscribe_questions
  ADD COLUMN IF NOT EXISTS visual_svg text,
  ADD COLUMN IF NOT EXISTS visual_type text;

UPDATE public.zscribe_questions
SET visual_svg = '',
    visual_type = CASE WHEN diagram_required = true THEN 'ai_image' ELSE 'none' END,
    updated_at = now()
WHERE visual_svg IS NOT NULL AND visual_svg <> '';

DELETE FROM public.diagram_images
WHERE svg_code IS NOT NULL AND svg_code <> '';