-- Roles infrastructure (idempotent)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own roles" ON public.user_roles;
CREATE POLICY "Users can read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Subtopic videos table
CREATE TABLE IF NOT EXISTS public.subtopic_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_key text NOT NULL,
  topic_id text NOT NULL,
  subtopic text NOT NULL,
  title text NOT NULL,
  youtube_id text NOT NULL,
  label text NOT NULL DEFAULT 'Quick explanation',
  source text NOT NULL DEFAULT '',
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subtopic_videos_lookup
  ON public.subtopic_videos (subject_key, topic_id, subtopic, sort_order)
  WHERE is_active = true;

ALTER TABLE public.subtopic_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active videos" ON public.subtopic_videos;
CREATE POLICY "Anyone can view active videos" ON public.subtopic_videos
  FOR SELECT TO anon, authenticated USING (is_active = true OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can insert videos" ON public.subtopic_videos;
CREATE POLICY "Admins can insert videos" ON public.subtopic_videos
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can update videos" ON public.subtopic_videos;
CREATE POLICY "Admins can update videos" ON public.subtopic_videos
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete videos" ON public.subtopic_videos;
CREATE POLICY "Admins can delete videos" ON public.subtopic_videos
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_subtopic_videos_updated ON public.subtopic_videos;
CREATE TRIGGER trg_subtopic_videos_updated
  BEFORE UPDATE ON public.subtopic_videos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();