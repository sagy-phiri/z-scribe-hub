
-- 1. AI cache: tighten read policy
DROP POLICY IF EXISTS "ai_cache readable by anon" ON public.ai_cache;
DROP POLICY IF EXISTS "ai_cache readable by authenticated" ON public.ai_cache;

CREATE POLICY "ai_cache readable by owner or shared"
ON public.ai_cache FOR SELECT
TO authenticated
USING (user_id IS NULL OR auth.uid() = user_id);

-- 2. Buddy invites: remove enumeration
DROP POLICY IF EXISTS "Anyone authenticated can read by code to accept" ON public.buddy_invites;
DROP POLICY IF EXISTS "Accepter can update invite" ON public.buddy_invites;

-- Atomic invite acceptance RPC
CREATE OR REPLACE FUNCTION public.accept_buddy_invite(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite public.buddy_invites%ROWTYPE;
  v_uid uuid := auth.uid();
  a uuid; b uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_invite FROM public.buddy_invites WHERE code = p_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid invite');
  END IF;
  IF v_invite.from_user = v_uid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot accept your own invite');
  END IF;
  IF v_invite.accepted_by IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invite already used');
  END IF;

  UPDATE public.buddy_invites
    SET accepted_by = v_uid, accepted_at = now()
    WHERE id = v_invite.id AND accepted_by IS NULL;

  IF v_invite.from_user < v_uid THEN
    a := v_invite.from_user; b := v_uid;
  ELSE
    a := v_uid; b := v_invite.from_user;
  END IF;

  INSERT INTO public.buddies (user_a, user_b) VALUES (a, b)
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_buddy_invite(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.accept_buddy_invite(text) TO authenticated;

-- 3. Progress RPCs: ownership checks
CREATE OR REPLACE FUNCTION public.upsert_student_progress(p_user_id uuid, p_subject_key text, p_topic_id text, p_subtopic text, p_correct boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  INSERT INTO public.student_progress (user_id, subject_key, topic_id, subtopic, questions_attempted, questions_correct, last_studied_at, updated_at)
  VALUES (p_user_id, p_subject_key, p_topic_id, p_subtopic, 1, CASE WHEN p_correct THEN 1 ELSE 0 END, now(), now())
  ON CONFLICT (user_id, subject_key, topic_id, subtopic)
  DO UPDATE SET
    questions_attempted = student_progress.questions_attempted + 1,
    questions_correct = student_progress.questions_correct + CASE WHEN p_correct THEN 1 ELSE 0 END,
    last_studied_at = now(),
    updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_summary_read(p_user_id uuid, p_subject_key text, p_topic_id text, p_subtopic text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  INSERT INTO public.student_progress (user_id, subject_key, topic_id, subtopic, summaries_read, last_studied_at, updated_at)
  VALUES (p_user_id, p_subject_key, p_topic_id, p_subtopic, 1, now(), now())
  ON CONFLICT (user_id, subject_key, topic_id, subtopic)
  DO UPDATE SET
    summaries_read = student_progress.summaries_read + 1,
    last_studied_at = now(),
    updated_at = now();
END;
$$;

-- 4. answer_history: cap points_awarded at question marks
CREATE OR REPLACE FUNCTION public.validate_answer_history()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_max int;
BEGIN
  SELECT marks INTO v_max FROM public.practice_questions WHERE id = NEW.question_id;
  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Invalid question_id';
  END IF;
  IF NEW.points_awarded < 0 THEN
    NEW.points_awarded := 0;
  ELSIF NEW.points_awarded > v_max THEN
    NEW.points_awarded := v_max;
  END IF;
  IF NEW.is_correct AND NEW.points_awarded < v_max THEN
    NEW.is_correct := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_answer_history_trg ON public.answer_history;
CREATE TRIGGER validate_answer_history_trg
BEFORE INSERT OR UPDATE ON public.answer_history
FOR EACH ROW EXECUTE FUNCTION public.validate_answer_history();

-- 5. Lock down SECURITY DEFINER functions (revoke from anon)
REVOKE EXECUTE ON FUNCTION public.upsert_student_progress(uuid, text, text, text, boolean) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.upsert_student_progress(uuid, text, text, text, boolean) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.mark_summary_read(uuid, text, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.mark_summary_read(uuid, text, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_weekly_leaderboard(text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_pilot_stats(text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_pilot_stats(text) TO authenticated;
