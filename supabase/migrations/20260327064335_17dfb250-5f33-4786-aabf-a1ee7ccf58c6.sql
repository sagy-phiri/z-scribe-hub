ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS learning_style text DEFAULT 'mixed';

CREATE TABLE public.student_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  subject_key text NOT NULL,
  topic_id text NOT NULL,
  subtopic text NOT NULL,
  note_text text NOT NULL,
  ai_feedback jsonb,
  improved_notes text,
  missing_concepts text[],
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.student_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own notes" ON public.student_notes
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);