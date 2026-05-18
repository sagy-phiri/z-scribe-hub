
-- AI failure-proof system: mode, global budget, provider cooldowns, RPCs

ALTER TABLE public.ai_settings
  ADD COLUMN IF NOT EXISTS ai_mode text NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS daily_global_ai_calls_limit int NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS daily_global_ai_budget numeric NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS auto_summary_generation_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_question_generation_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS free_daily_image_limit int NOT NULL DEFAULT 0;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_settings_mode_check') THEN
    ALTER TABLE public.ai_settings
      ADD CONSTRAINT ai_settings_mode_check
      CHECK (ai_mode IN ('auto','full','limited','no_ai'));
  END IF;
END $$;

ALTER TABLE public.ai_provider_status
  ADD COLUMN IF NOT EXISTS cooldown_until timestamptz,
  ADD COLUMN IF NOT EXISTS consecutive_failures int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rate_limited boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS balance_issue boolean NOT NULL DEFAULT false;

-- Anyone can read ai_provider_status already; let students see it for the banner
-- (cooldown_until exposes no secret)

-- Make sure ai_settings has a row 1
INSERT INTO public.ai_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Allow service role to write ai_usage_daily (currently read-only)
DROP POLICY IF EXISTS "service role manages ai usage daily" ON public.ai_usage_daily;
CREATE POLICY "service role manages ai usage daily"
  ON public.ai_usage_daily FOR ALL TO public
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_daily_user_date_uniq
  ON public.ai_usage_daily(user_id, usage_date);

-- compute_ai_mode: settings override wins, otherwise derive from live signals
CREATE OR REPLACE FUNCTION public.compute_ai_mode()
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.ai_settings%ROWTYPE;
  calls_today int;
  healthy_providers int;
BEGIN
  SELECT * INTO s FROM public.ai_settings WHERE id = 1;
  IF s.ai_enabled = false THEN RETURN 'no_ai'; END IF;
  IF s.ai_mode IN ('full','limited','no_ai') THEN RETURN s.ai_mode; END IF;

  SELECT COALESCE(SUM(count),0) INTO calls_today
    FROM public.ai_usage_daily WHERE usage_date = CURRENT_DATE;
  IF calls_today >= s.daily_global_ai_calls_limit THEN RETURN 'no_ai'; END IF;

  SELECT COUNT(*) INTO healthy_providers FROM public.ai_provider_status
    WHERE enabled = true AND (cooldown_until IS NULL OR cooldown_until < now());
  IF healthy_providers = 0 THEN RETURN 'no_ai'; END IF;

  IF calls_today >= (s.daily_global_ai_calls_limit * 0.8)::int OR healthy_providers <= 2 THEN
    RETURN 'limited';
  END IF;
  RETURN 'full';
END;
$$;

-- consume_ai_quota: atomic per-user + global quota check + increment
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_user_id uuid, p_task_type text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.ai_settings%ROWTYPE;
  is_admin boolean;
  per_user_limit int;
  user_today int;
  global_today int;
BEGIN
  SELECT * INTO s FROM public.ai_settings WHERE id = 1;
  IF s.ai_enabled = false THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'ai_disabled');
  END IF;

  SELECT COALESCE(SUM(count),0) INTO global_today
    FROM public.ai_usage_daily WHERE usage_date = CURRENT_DATE;
  IF global_today >= s.daily_global_ai_calls_limit THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'global_limit',
      'global_remaining', 0);
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT public.has_role(p_user_id, 'admin') INTO is_admin;
    per_user_limit := CASE WHEN is_admin THEN s.admin_daily_text_limit ELSE s.free_daily_text_limit END;

    SELECT COALESCE(count,0) INTO user_today
      FROM public.ai_usage_daily
      WHERE user_id = p_user_id AND usage_date = CURRENT_DATE;

    IF user_today >= per_user_limit THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'user_limit',
        'remaining', 0, 'global_remaining', s.daily_global_ai_calls_limit - global_today);
    END IF;

    INSERT INTO public.ai_usage_daily (user_id, usage_date, count)
      VALUES (p_user_id, CURRENT_DATE, 1)
      ON CONFLICT (user_id, usage_date)
      DO UPDATE SET count = ai_usage_daily.count + 1, updated_at = now();

    RETURN jsonb_build_object(
      'allowed', true,
      'remaining', GREATEST(per_user_limit - user_today - 1, 0),
      'global_remaining', s.daily_global_ai_calls_limit - global_today - 1
    );
  END IF;

  RETURN jsonb_build_object('allowed', true,
    'global_remaining', s.daily_global_ai_calls_limit - global_today - 1);
END;
$$;

-- Provider failure recorder: bumps consecutive_failures and sets 30-min cooldown after 3
CREATE OR REPLACE FUNCTION public.record_provider_failure(p_provider text, p_error text, p_rate_limited boolean DEFAULT false, p_balance_issue boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fails int;
BEGIN
  UPDATE public.ai_provider_status
     SET consecutive_failures = consecutive_failures + 1,
         failure_count = failure_count + 1,
         last_failure_at = now(),
         last_error = LEFT(COALESCE(p_error,'error'), 500),
         rate_limited = p_rate_limited,
         balance_issue = p_balance_issue,
         cooldown_until = CASE WHEN consecutive_failures + 1 >= 3
                               THEN now() + interval '30 minutes'
                               ELSE cooldown_until END
   WHERE provider = p_provider;

  IF NOT FOUND THEN
    INSERT INTO public.ai_provider_status (provider, enabled, consecutive_failures, failure_count, last_failure_at, last_error, rate_limited, balance_issue)
    VALUES (p_provider, true, 1, 1, now(), LEFT(COALESCE(p_error,'error'), 500), p_rate_limited, p_balance_issue);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_provider_success(p_provider text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ai_provider_status
     SET consecutive_failures = 0,
         success_count = success_count + 1,
         last_success_at = now(),
         rate_limited = false,
         balance_issue = false,
         cooldown_until = NULL
   WHERE provider = p_provider;
  IF NOT FOUND THEN
    INSERT INTO public.ai_provider_status (provider, enabled, success_count, last_success_at)
    VALUES (p_provider, true, 1, now());
  END IF;
END;
$$;
