ALTER TABLE public.daily_quotes ADD COLUMN IF NOT EXISTS featured_on date;
CREATE POLICY "Super admins read all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS "Admins manage quotes" ON public.daily_quotes;
CREATE POLICY "Admins manage quotes" ON public.daily_quotes FOR ALL TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));