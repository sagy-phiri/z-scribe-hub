CREATE TABLE public.shared_papers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL,
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
 subject text NOT NULL,
 is_shared boolean NOT NULL DEFAULT false,
 questions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(questions) = 'array'),
 question_file text,
 scheme_file text,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_papers TO authenticated;
GRANT ALL ON public.shared_papers TO service_role;
ALTER TABLE public.shared_papers ENABLE ROW LEVEL SECURITY;
CREATE POLICY paper_read ON public.shared_papers FOR SELECT TO authenticated USING (owner_id = auth.uid() OR is_shared);
CREATE POLICY paper_insert ON public.shared_papers FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY paper_update ON public.shared_papers FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY paper_delete ON public.shared_papers FOR DELETE TO authenticated USING (owner_id = auth.uid());
CREATE INDEX shared_papers_library_idx ON public.shared_papers (is_shared, created_at DESC);
CREATE INDEX shared_papers_owner_idx ON public.shared_papers (owner_id, created_at DESC);
CREATE POLICY paper_files_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'paper-practice' AND EXISTS (SELECT 1 FROM public.shared_papers p WHERE p.id::text = (storage.foldername(name))[2] AND p.owner_id::text = (storage.foldername(name))[1] AND (p.owner_id = auth.uid() OR p.is_shared)));
CREATE POLICY paper_files_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'paper-practice' AND (storage.foldername(name))[1] = auth.uid()::text AND EXISTS (SELECT 1 FROM public.shared_papers p WHERE p.id::text = (storage.foldername(name))[2] AND p.owner_id = auth.uid()));
CREATE POLICY paper_files_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'paper-practice' AND (storage.foldername(name))[1] = auth.uid()::text);