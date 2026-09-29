DELETE FROM public.zscribe_summaries WHERE generated_by_provider IS DISTINCT FROM 'ollama';
DELETE FROM public.batch_generation_items WHERE summary_id IS NOT NULL AND summary_id NOT IN (SELECT id FROM public.zscribe_summaries);
DROP POLICY IF EXISTS "Students see approved questions" ON public.zscribe_questions;
CREATE POLICY "Students see approved questions" ON public.zscribe_questions FOR SELECT USING (status IN ('approved','published') OR has_role(auth.uid(), 'admin'::app_role));