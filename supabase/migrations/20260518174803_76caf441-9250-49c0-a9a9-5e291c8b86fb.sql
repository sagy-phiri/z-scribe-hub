
-- Extend zscribe_summaries with interactive sections
ALTER TABLE public.zscribe_summaries
  ADD COLUMN IF NOT EXISTS hook text,
  ADD COLUMN IF NOT EXISTS big_idea text,
  ADD COLUMN IF NOT EXISTS simple_explanation jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS real_life_uses jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS career_connections jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS exam_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS say_this_not_that jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS memory_tricks jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS active_recall jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS mini_practice jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS quick_recap jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS listen_script text,
  ADD COLUMN IF NOT EXISTS read_time_minutes integer DEFAULT 5,
  ADD COLUMN IF NOT EXISTS difficulty_level text DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS approved_by uuid;

-- Unique constraint so upsert(subject,topic,subtopic) works
CREATE UNIQUE INDEX IF NOT EXISTS zscribe_summaries_uniq
  ON public.zscribe_summaries (subject, topic, subtopic);

-- Visuals table (editable SVG / CSS / images / flowcharts)
CREATE TABLE IF NOT EXISTS public.zscribe_visuals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  summary_id uuid REFERENCES public.zscribe_summaries(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL,
  subtopic text NOT NULL,
  visual_type text NOT NULL DEFAULT 'svg_diagram',
  title text NOT NULL,
  description text,
  svg_code text,
  animation_code text,
  labels jsonb NOT NULL DEFAULT '[]'::jsonb,
  image_url text,
  sort_order integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.zscribe_visuals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage visuals" ON public.zscribe_visuals
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Anyone reads approved visuals" ON public.zscribe_visuals
  FOR SELECT USING (status IN ('approved','published') OR has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER zscribe_visuals_updated BEFORE UPDATE ON public.zscribe_visuals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS zscribe_visuals_lookup
  ON public.zscribe_visuals (subject, topic, subtopic);

-- Student per-summary progress
CREATE TABLE IF NOT EXISTS public.student_summary_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  summary_id uuid NOT NULL REFERENCES public.zscribe_summaries(id) ON DELETE CASCADE,
  completed_sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  active_recall_attempts jsonb NOT NULL DEFAULT '{}'::jsonb,
  checklist_completed jsonb NOT NULL DEFAULT '[]'::jsonb,
  listened boolean NOT NULL DEFAULT false,
  listen_progress integer NOT NULL DEFAULT 0,
  saved_to_notes boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, summary_id)
);
ALTER TABLE public.student_summary_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own summary progress" ON public.student_summary_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER student_summary_progress_updated BEFORE UPDATE ON public.student_summary_progress
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Extend student_notes with summary linkage
ALTER TABLE public.student_notes
  ADD COLUMN IF NOT EXISTS summary_id uuid REFERENCES public.zscribe_summaries(id) ON DELETE SET NULL;
