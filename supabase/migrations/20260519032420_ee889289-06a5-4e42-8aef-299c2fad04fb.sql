-- Seed super_admin for saggyPhiri@outlook.com if profile already exists
INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'super_admin'::app_role
FROM public.profiles p
WHERE LOWER(p.email) = 'saggyphiri@outlook.com'
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'admin'::app_role
FROM public.profiles p
WHERE LOWER(p.email) = 'saggyphiri@outlook.com'
ON CONFLICT (user_id, role) DO NOTHING;

-- USER PERMISSIONS
CREATE TABLE IF NOT EXISTS public.user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  user_email text,
  permission_key text NOT NULL,
  granted_by uuid,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, permission_key)
);
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.pending_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  permission_keys jsonb NOT NULL DEFAULT '[]'::jsonb,
  role_to_assign text,
  invited_by uuid,
  claimed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pending_permissions ENABLE ROW LEVEL SECURITY;

-- Helpers
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('super_admin'::app_role, 'admin'::app_role)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.is_super_admin(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    public.is_super_admin(_user_id)
    OR EXISTS (
      SELECT 1 FROM public.user_permissions
      WHERE user_id = _user_id AND permission_key = _permission AND active = true
    )
$$;
REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text) TO authenticated;

-- Auto-grant trigger
CREATE OR REPLACE FUNCTION public.auto_grant_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF LOWER(NEW.email) = 'saggyphiri@outlook.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin'::app_role)
      ON CONFLICT (user_id, role) DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin'::app_role)
      ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  INSERT INTO public.user_permissions (user_id, user_email, permission_key, granted_by)
  SELECT NEW.id, NEW.email, pk, pp.invited_by
  FROM public.pending_permissions pp
  CROSS JOIN LATERAL jsonb_array_elements_text(pp.permission_keys) AS pk
  WHERE LOWER(pp.email) = LOWER(NEW.email) AND pp.claimed = false
  ON CONFLICT (user_id, permission_key) DO NOTHING;

  UPDATE public.pending_permissions
    SET claimed = true
    WHERE LOWER(email) = LOWER(NEW.email) AND claimed = false;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_auto_grant_super_admin ON public.profiles;
CREATE TRIGGER trg_auto_grant_super_admin
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.auto_grant_super_admin();

-- Policies (created after helpers exist)
DROP POLICY IF EXISTS "Users read own permissions" ON public.user_permissions;
CREATE POLICY "Users read own permissions" ON public.user_permissions
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Super admins manage permissions" ON public.user_permissions;
CREATE POLICY "Super admins manage permissions" ON public.user_permissions
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Super admins manage pending permissions" ON public.pending_permissions;
CREATE POLICY "Super admins manage pending permissions" ON public.pending_permissions
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- BATCH GENERATION
CREATE TABLE IF NOT EXISTS public.batch_generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type text NOT NULL,
  subject text NOT NULL,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtopics jsonb NOT NULL DEFAULT '[]'::jsonb,
  options jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  generated_count int NOT NULL DEFAULT 0,
  skipped_count int NOT NULL DEFAULT 0,
  failed_count int NOT NULL DEFAULT 0,
  total_count int NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.batch_generation_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage batch jobs" ON public.batch_generation_jobs;
CREATE POLICY "Admins manage batch jobs" ON public.batch_generation_jobs
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.batch_generation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.batch_generation_jobs(id) ON DELETE CASCADE,
  subject text NOT NULL,
  topic text NOT NULL,
  subtopic text NOT NULL,
  item_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.batch_generation_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage batch items" ON public.batch_generation_items;
CREATE POLICY "Admins manage batch items" ON public.batch_generation_items
  FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- SUMMARIES + QUESTIONS + VISUALS new columns
ALTER TABLE public.zscribe_summaries
  ADD COLUMN IF NOT EXISTS formulas jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS equations jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS worked_examples jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by uuid;

ALTER TABLE public.zscribe_questions
  ADD COLUMN IF NOT EXISTS question_title text,
  ADD COLUMN IF NOT EXISTS time_limit_minutes int,
  ADD COLUMN IF NOT EXISTS rejected_phrases jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS say_this_not_that jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS hint text,
  ADD COLUMN IF NOT EXISTS formula_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS diagram_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS visual_id uuid,
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid;

ALTER TABLE public.zscribe_visuals
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS approved_by uuid;

-- ADMIN ACTIVITY LOG
CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  user_email text,
  action_type text NOT NULL,
  target_table text,
  target_id text,
  description text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Super admins read activity" ON public.admin_activity_log;
CREATE POLICY "Super admins read activity" ON public.admin_activity_log
  FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS "Admins insert activity" ON public.admin_activity_log;
CREATE POLICY "Admins insert activity" ON public.admin_activity_log
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_super_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_admin_activity_created ON public.admin_activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_batch_items_job ON public.batch_generation_items(job_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_user ON public.user_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_zscribe_summaries_lookup ON public.zscribe_summaries(subject, topic, subtopic);
CREATE INDEX IF NOT EXISTS idx_zscribe_questions_lookup ON public.zscribe_questions(subject, topic, subtopic, status);
CREATE INDEX IF NOT EXISTS idx_zscribe_visuals_lookup ON public.zscribe_visuals(subject, topic, subtopic);