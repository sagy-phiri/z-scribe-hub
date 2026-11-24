CREATE TABLE public.account_signin_pins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_salt text NOT NULL,
  pin_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_signin_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_signin_pins FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_signin_pins TO service_role;

CREATE TABLE public.account_signin_pin_challenges (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX account_signin_pin_challenges_expiry_idx
  ON public.account_signin_pin_challenges(expires_at);

ALTER TABLE public.account_signin_pin_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_signin_pin_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_signin_pin_challenges TO service_role;

CREATE TABLE public.auth_pin_rate_limits (
  key_hash text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.auth_pin_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_pin_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.auth_pin_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.find_auth_user_for_pin(p_email text)
RETURNS TABLE (user_id uuid, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id, u.email::text
  FROM auth.users AS u
  WHERE lower(u.email) = lower(btrim(p_email))
    AND u.email_confirmed_at IS NOT NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.find_auth_user_for_pin(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_auth_user_for_pin(text) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_auth_pin_rate_limit(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_attempts integer;
BEGIN
  IF p_limit < 1 OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;

  INSERT INTO public.auth_pin_rate_limits AS limits (key_hash, window_started_at, attempts)
  VALUES (p_key_hash, pg_catalog.now(), 1)
  ON CONFLICT (key_hash) DO UPDATE
  SET
    attempts = CASE
      WHEN limits.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds) THEN 1
      ELSE limits.attempts + 1
    END,
    window_started_at = CASE
      WHEN limits.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds) THEN pg_catalog.now()
      ELSE limits.window_started_at
    END,
    updated_at = pg_catalog.now()
  RETURNING attempts INTO v_attempts;

  RETURN v_attempts <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_auth_pin_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_auth_pin_rate_limit(text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_auth_pin_challenge(
  p_challenge_id uuid,
  p_code_hash text
)
RETURNS TABLE (user_id uuid, email text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_challenge public.account_signin_pin_challenges%ROWTYPE;
BEGIN
  SELECT * INTO v_challenge
  FROM public.account_signin_pin_challenges
  WHERE id = p_challenge_id
  FOR UPDATE;

  IF NOT FOUND
    OR v_challenge.consumed_at IS NOT NULL
    OR v_challenge.expires_at <= pg_catalog.now()
    OR v_challenge.attempts >= 5
  THEN
    RETURN;
  END IF;

  IF v_challenge.code_hash <> p_code_hash THEN
    UPDATE public.account_signin_pin_challenges
    SET attempts = attempts + 1
    WHERE id = p_challenge_id;
    RETURN;
  END IF;

  UPDATE public.account_signin_pin_challenges
  SET consumed_at = pg_catalog.now()
  WHERE id = p_challenge_id;

  RETURN QUERY SELECT v_challenge.user_id, v_challenge.email;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_auth_pin_challenge(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_auth_pin_challenge(uuid, text) TO service_role;
