CREATE OR REPLACE FUNCTION public.get_buddy_profiles(p_user_ids uuid[])
RETURNS TABLE(id uuid, handle text, school_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  RETURN QUERY
  SELECT p.id, COALESCE(NULLIF(BTRIM(p.handle), ''), 'Anon_' || LEFT(p.id::text, 4)), COALESCE(p.school_name, '')
  FROM public.profiles AS p
  WHERE p.id = ANY(COALESCE(p_user_ids, ARRAY[]::uuid[]))
    AND EXISTS (SELECT 1 FROM public.buddies AS b
      WHERE (b.user_a = auth.uid() AND b.user_b = p.id) OR (b.user_b = auth.uid() AND b.user_a = p.id));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_buddy_profiles(uuid[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_buddy_profiles(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_owner_account(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth
AS $$
  SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = _user_id
    AND lower(u.email) = 'saggyphiri@outlook.com' AND u.email_confirmed_at IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.is_owner_account(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_owner_account(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    OR (_role IN ('admin','super_admin') AND public.is_owner_account(_user_id))
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin')
    OR public.is_owner_account(_user_id)
$$;