
CREATE TABLE public.examiner_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  year INTEGER NOT NULL,
  title TEXT NOT NULL,
  download_url TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.examiner_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read examiner reports"
  ON public.examiner_reports
  FOR SELECT
  TO anon, authenticated
  USING (true);
