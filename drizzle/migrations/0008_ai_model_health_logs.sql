CREATE TABLE public.ai_model_health_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL, secret_name text NOT NULL, model text NOT NULL, capability text NOT NULL CHECK (capability IN ('text','image')), status text NOT NULL CHECK (status IN ('success','error','missing')), http_status integer, latency_ms integer NOT NULL DEFAULT 0, error text, function_name text NOT NULL, checked_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.ai_model_health_logs TO authenticated;
GRANT ALL ON public.ai_model_health_logs TO service_role;
ALTER TABLE public.ai_model_health_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "AI administrators read model health" ON public.ai_model_health_logs FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()) OR public.has_permission(auth.uid(), 'ai'));
CREATE INDEX ai_model_health_logs_checked_idx ON public.ai_model_health_logs (checked_at DESC);
CREATE INDEX ai_model_health_logs_model_idx ON public.ai_model_health_logs (provider,model,secret_name,checked_at DESC);