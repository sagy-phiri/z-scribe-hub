ALTER TABLE public.ai_settings ADD COLUMN IF NOT EXISTS autonomous_generation_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.ai_settings ADD COLUMN IF NOT EXISTS auto_diagram_generation_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.ai_settings ADD COLUMN IF NOT EXISTS auto_video_generation_enabled boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.ai_settings.autonomous_generation_enabled IS 'Explicit administrator master switch for background generation; provider recovery and scheduled ticks must never enable it.';