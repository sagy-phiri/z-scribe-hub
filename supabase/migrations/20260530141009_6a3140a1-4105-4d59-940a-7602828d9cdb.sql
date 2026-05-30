
-- 1. Extend zscribe_questions with image + publish metadata
ALTER TABLE public.zscribe_questions
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS image_alt_text text,
  ADD COLUMN IF NOT EXISTS diagram_type text,
  ADD COLUMN IF NOT EXISTS diagram_prompt text,
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

-- Backfill published_at for already-published rows
UPDATE public.zscribe_questions
   SET published_at = COALESCE(published_at, updated_at)
 WHERE status = 'published' AND published_at IS NULL;

-- 2. Indexes for fast subtopic lookups
CREATE INDEX IF NOT EXISTS idx_zscribe_questions_lookup
  ON public.zscribe_questions (subject, topic, subtopic, status);
CREATE INDEX IF NOT EXISTS idx_zscribe_questions_status_pub
  ON public.zscribe_questions (status, published_at DESC);

-- 3. Unique constraint on syllabus points for safe upsert
CREATE UNIQUE INDEX IF NOT EXISTS uq_biology_syllabus_points_unique
  ON public.biology_syllabus_points (topic, subtopic, content_point);

CREATE INDEX IF NOT EXISTS idx_biology_syllabus_points_subtopic
  ON public.biology_syllabus_points (topic, subtopic) WHERE is_active = true;

-- 4. Storage bucket for question images (ChatGPT uploads)
INSERT INTO storage.buckets (id, name, public)
VALUES ('question-images', 'question-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Public read
DROP POLICY IF EXISTS "Question images public read" ON storage.objects;
CREATE POLICY "Question images public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'question-images');

-- Admin / authenticated upload
DROP POLICY IF EXISTS "Admins upload question images" ON storage.objects;
CREATE POLICY "Admins upload question images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'question-images'
    AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.is_super_admin(auth.uid()))
  );

DROP POLICY IF EXISTS "Admins update question images" ON storage.objects;
CREATE POLICY "Admins update question images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'question-images'
    AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.is_super_admin(auth.uid()))
  );

DROP POLICY IF EXISTS "Admins delete question images" ON storage.objects;
CREATE POLICY "Admins delete question images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'question-images'
    AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.is_super_admin(auth.uid()))
  );
