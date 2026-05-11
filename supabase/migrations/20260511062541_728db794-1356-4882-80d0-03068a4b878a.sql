
-- Anonymous handle for leaderboards
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS handle TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_key ON public.profiles(handle) WHERE handle IS NOT NULL;

-- Study buddies: invites
CREATE TABLE IF NOT EXISTS public.buddy_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user UUID NOT NULL,
  code TEXT NOT NULL UNIQUE,
  accepted_by UUID,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.buddy_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users create own invites" ON public.buddy_invites
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = from_user);
CREATE POLICY "Users read own invites" ON public.buddy_invites
  FOR SELECT TO authenticated USING (auth.uid() = from_user OR auth.uid() = accepted_by);
CREATE POLICY "Anyone authenticated can read by code to accept" ON public.buddy_invites
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Accepter can update invite" ON public.buddy_invites
  FOR UPDATE TO authenticated USING (auth.uid() <> from_user AND accepted_by IS NULL);

-- Buddies (paired)
CREATE TABLE IF NOT EXISTS public.buddies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a UUID NOT NULL,
  user_b UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT buddies_pair_unique UNIQUE (user_a, user_b),
  CONSTRAINT buddies_no_self CHECK (user_a <> user_b)
);
ALTER TABLE public.buddies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own buddies" ON public.buddies
  FOR SELECT TO authenticated USING (auth.uid() = user_a OR auth.uid() = user_b);
CREATE POLICY "Users create own buddies" ON public.buddies
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_a OR auth.uid() = user_b);
CREATE POLICY "Users delete own buddies" ON public.buddies
  FOR DELETE TO authenticated USING (auth.uid() = user_a OR auth.uid() = user_b);

-- Nudges
CREATE TABLE IF NOT EXISTS public.buddy_nudges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user UUID NOT NULL,
  to_user UUID NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.buddy_nudges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users send nudges" ON public.buddy_nudges
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = from_user);
CREATE POLICY "Users read own nudges" ON public.buddy_nudges
  FOR SELECT TO authenticated USING (auth.uid() = from_user OR auth.uid() = to_user);
CREATE POLICY "Recipients mark nudges read" ON public.buddy_nudges
  FOR UPDATE TO authenticated USING (auth.uid() = to_user);

-- Public-but-anonymous leaderboard view: read-only access to handle, school, selected_subjects
-- (we already restrict full profiles to owner; create a SECURITY DEFINER function instead)
CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(scope TEXT, school TEXT)
RETURNS TABLE(
  user_id UUID,
  handle TEXT,
  school_name TEXT,
  xp INTEGER,
  questions INTEGER,
  correct INTEGER,
  accuracy NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH week_start AS (
    SELECT date_trunc('week', now()) AS ws
  ),
  agg AS (
    SELECT
      ah.user_id,
      COUNT(*)::int AS questions,
      SUM(CASE WHEN ah.is_correct THEN 1 ELSE 0 END)::int AS correct,
      SUM(ah.points_awarded)::int AS xp
    FROM public.answer_history ah, week_start w
    WHERE ah.created_at >= w.ws
    GROUP BY ah.user_id
  )
  SELECT
    a.user_id,
    COALESCE(p.handle, 'Anon_' || substr(a.user_id::text, 1, 4)) AS handle,
    COALESCE(p.school_name, '') AS school_name,
    a.xp,
    a.questions,
    a.correct,
    CASE WHEN a.questions > 0 THEN ROUND((a.correct::numeric / a.questions) * 100, 1) ELSE 0 END AS accuracy
  FROM agg a
  LEFT JOIN public.profiles p ON p.id = a.user_id
  WHERE
    (scope = 'national')
    OR (scope = 'school' AND school IS NOT NULL AND p.school_name = school)
  ORDER BY a.xp DESC
  LIMIT 100;
$$;

GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(TEXT, TEXT) TO authenticated;
