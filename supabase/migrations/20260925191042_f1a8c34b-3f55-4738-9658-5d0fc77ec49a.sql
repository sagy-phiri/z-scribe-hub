-- Pin search_path on email queue helpers
ALTER FUNCTION public.move_to_dlq(text,text,bigint,jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text,integer,integer) SET search_path = public, pgmq;
ALTER FUNCTION public.enqueue_email(text,jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text,bigint) SET search_path = public, pgmq;

-- Student-facing content: signed-in users only
DROP POLICY "Anyone can read examiner reports" ON public.examiner_reports;
CREATE POLICY "Signed-in read examiner reports" ON public.examiner_reports FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Anyone can read summaries" ON public.study_summaries;
CREATE POLICY "Signed-in read summaries" ON public.study_summaries FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Anyone authenticated can read exam papers" ON public.exam_papers;
CREATE POLICY "Signed-in read exam papers" ON public.exam_papers FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "diagrams readable by all" ON public.diagram_images;
CREATE POLICY "Signed-in read diagrams" ON public.diagram_images FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Anyone reads settings" ON public.ai_settings;
CREATE POLICY "Signed-in read settings" ON public.ai_settings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Anyone reads syllabus points" ON public.biology_syllabus_points;
CREATE POLICY "Signed-in read syllabus points" ON public.biology_syllabus_points FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Anyone reads syllabus content points" ON public.syllabus_content_points;
CREATE POLICY "Signed-in read content points" ON public.syllabus_content_points FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "Quotes are readable by everyone" ON public.daily_quotes;
CREATE POLICY "Signed-in read quotes" ON public.daily_quotes FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "auth read coverage" ON public.syllabus_coverage;
CREATE POLICY "Signed-in read coverage" ON public.syllabus_coverage FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "public read command words" ON public.command_words;
CREATE POLICY "Signed-in read command words" ON public.command_words FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "auth read assessments" ON public.assessment_objects;
CREATE POLICY "Signed-in read assessments" ON public.assessment_objects FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY "auth read assess q" ON public.assessment_questions;
CREATE POLICY "Signed-in read assessment questions" ON public.assessment_questions FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

-- Internal engine data: admins/editors only
DROP POLICY "Anyone reads provider status" ON public.ai_provider_status;
CREATE POLICY "Admins read provider status" ON public.ai_provider_status FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'ai'));
DROP POLICY "Anyone reads templates" ON public.biology_question_templates;
CREATE POLICY "Editors read templates" ON public.biology_question_templates FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));
DROP POLICY "Authenticated read syllabus_versions" ON public.syllabus_versions;
CREATE POLICY "Editors read syllabus_versions" ON public.syllabus_versions FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));
DROP POLICY "auth read chunks" ON public.syllabus_ingest_chunks;
CREATE POLICY "Editors read chunks" ON public.syllabus_ingest_chunks FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));
DROP POLICY "auth read blueprints" ON public.assessment_blueprints;
CREATE POLICY "Editors read blueprints" ON public.assessment_blueprints FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));
DROP POLICY "auth read qa" ON public.assessment_qa_results;
CREATE POLICY "Editors read qa" ON public.assessment_qa_results FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));
DROP POLICY "auth read engine state" ON public.autonomous_engine_state;
CREATE POLICY "Editors read engine state" ON public.autonomous_engine_state FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(),'questions'));

-- Public buckets serve files by URL; drop broad listing policies
DROP POLICY "Diagram images public read" ON storage.objects;
DROP POLICY "Question images public read" ON storage.objects;