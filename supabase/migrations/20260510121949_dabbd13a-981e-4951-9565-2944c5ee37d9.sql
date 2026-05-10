CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TABLE public.exam_papers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subject_key TEXT NOT NULL,
  paper_type TEXT NOT NULL CHECK (paper_type IN ('paper1','paper2')),
  title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  total_marks INTEGER NOT NULL DEFAULT 80,
  questions JSONB NOT NULL,
  grade_boundaries JSONB NOT NULL DEFAULT '{"A":75,"B":65,"C":55,"D":45,"E":35,"U":0}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_exam_papers_subject_type ON public.exam_papers(subject_key, paper_type);
ALTER TABLE public.exam_papers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone authenticated can read exam papers"
  ON public.exam_papers FOR SELECT TO authenticated USING (true);

CREATE TABLE public.exam_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  paper_id UUID NOT NULL REFERENCES public.exam_papers(id) ON DELETE CASCADE,
  subject_key TEXT NOT NULL,
  paper_type TEXT NOT NULL,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  breakdown JSONB,
  total_score INTEGER NOT NULL DEFAULT 0,
  total_marks INTEGER NOT NULL DEFAULT 0,
  percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
  predicted_grade TEXT,
  time_taken_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','graded')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_exam_attempts_user ON public.exam_attempts(user_id, subject_key);
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own attempts" ON public.exam_attempts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own attempts" ON public.exam_attempts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own attempts" ON public.exam_attempts FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER trg_exam_attempts_updated BEFORE UPDATE ON public.exam_attempts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();