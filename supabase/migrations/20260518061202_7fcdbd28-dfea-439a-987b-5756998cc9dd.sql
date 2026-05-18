
-- Z-Scribe AI infrastructure

CREATE TABLE public.zscribe_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  topic text NOT NULL,
  subtopic text NOT NULL,
  title text NOT NULL,
  short_summary text NOT NULL,
  key_definitions jsonb NOT NULL DEFAULT '[]'::jsonb,
  must_know_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  exam_tips jsonb NOT NULL DEFAULT '[]'::jsonb,
  common_mistakes jsonb NOT NULL DEFAULT '[]'::jsonb,
  quick_revision_checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  syllabus_alignment_notes text,
  generated_by_provider text,
  generated_by_model text,
  status text NOT NULL DEFAULT 'needs_review',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject, topic, subtopic)
);
ALTER TABLE public.zscribe_summaries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read non-draft summaries" ON public.zscribe_summaries
  FOR SELECT USING (status <> 'draft' OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins manage summaries" ON public.zscribe_summaries
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER zscribe_summaries_updated BEFORE UPDATE ON public.zscribe_summaries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.zscribe_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  topic text NOT NULL,
  subtopic text NOT NULL,
  difficulty text NOT NULL DEFAULT 'medium',
  question_type text NOT NULL DEFAULT 'short_answer',
  marks int NOT NULL DEFAULT 1,
  question_text text NOT NULL,
  model_answer text,
  marking_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  accepted_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text,
  common_mistakes jsonb NOT NULL DEFAULT '[]'::jsonb,
  exam_skill_tested text,
  generated_by_provider text,
  generated_by_model text,
  status text NOT NULL DEFAULT 'needs_review',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX zscribe_questions_lookup_idx ON public.zscribe_questions(subject, topic, subtopic, difficulty, status);
ALTER TABLE public.zscribe_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students see approved questions" ON public.zscribe_questions
  FOR SELECT USING (status = 'approved' OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins manage questions" ON public.zscribe_questions
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER zscribe_questions_updated BEFORE UPDATE ON public.zscribe_questions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.ai_cache_v2 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text NOT NULL UNIQUE,
  task_type text NOT NULL,
  subject text,
  topic text,
  subtopic text,
  input_hash text NOT NULL,
  provider text,
  model text,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_cache_v2 ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role only cache_v2" ON public.ai_cache_v2
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

CREATE TABLE public.ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  task_type text NOT NULL,
  provider text,
  model text,
  subject text,
  topic text,
  subtopic text,
  estimated_tokens int NOT NULL DEFAULT 0,
  estimated_cost numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_user_date_idx ON public.ai_usage(user_id, created_at);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own usage" ON public.ai_usage
  FOR SELECT USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.ai_settings (
  id int PRIMARY KEY DEFAULT 1,
  ai_enabled boolean NOT NULL DEFAULT true,
  lovable_ai_fallback_enabled boolean NOT NULL DEFAULT true,
  default_provider_priority jsonb NOT NULL DEFAULT '["groq","gemini","openrouter","mistral","deepseek","qwen","together","fireworks","cerebras","huggingface","lovable"]'::jsonb,
  free_daily_text_limit int NOT NULL DEFAULT 3,
  teacher_daily_text_limit int NOT NULL DEFAULT 20,
  admin_daily_text_limit int NOT NULL DEFAULT 100,
  summary_generation_enabled boolean NOT NULL DEFAULT true,
  question_generation_enabled boolean NOT NULL DEFAULT false,
  scanner_enabled boolean NOT NULL DEFAULT false,
  vision_ai_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_settings_singleton CHECK (id = 1)
);
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads settings" ON public.ai_settings FOR SELECT USING (true);
CREATE POLICY "Admins update settings" ON public.ai_settings FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins insert settings" ON public.ai_settings FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER ai_settings_updated BEFORE UPDATE ON public.ai_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.ai_settings (id) VALUES (1);

CREATE TABLE public.ai_provider_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT true,
  last_error text,
  last_failure_at timestamptz,
  last_success_at timestamptz,
  success_count int NOT NULL DEFAULT 0,
  failure_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_provider_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads provider status" ON public.ai_provider_status FOR SELECT USING (true);
CREATE POLICY "Admins manage provider status" ON public.ai_provider_status FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER ai_provider_status_updated BEFORE UPDATE ON public.ai_provider_status
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.ai_provider_status (provider, enabled) VALUES
  ('groq', true), ('gemini', true), ('openrouter', true), ('mistral', true),
  ('deepseek', true), ('qwen', true), ('together', true), ('fireworks', true),
  ('cerebras', true), ('huggingface', true), ('lovable', true);
