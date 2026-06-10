
-- 1. Drop FK from answer_history (keep rows; ID becomes a plain UUID)
ALTER TABLE public.answer_history
  DROP CONSTRAINT IF EXISTS answer_history_question_id_fkey;

-- 2. Drop and replace the validation trigger (no longer references practice_questions)
DROP TRIGGER IF EXISTS validate_answer_history_trg ON public.answer_history;
DROP FUNCTION IF EXISTS public.validate_answer_history();

CREATE OR REPLACE FUNCTION public.validate_answer_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.points_awarded < 0 THEN NEW.points_awarded := 0; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_answer_history_trg
  BEFORE INSERT OR UPDATE ON public.answer_history
  FOR EACH ROW EXECUTE FUNCTION public.validate_answer_history();

-- 3. Drop the legacy table
DROP TABLE IF EXISTS public.practice_questions CASCADE;
