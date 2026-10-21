CREATE TABLE public.demo_mark_attempts (id bigserial PRIMARY KEY, ip_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.demo_mark_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.demo_mark_attempts_id_seq TO service_role;
ALTER TABLE public.demo_mark_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX demo_mark_attempts_ip_time ON public.demo_mark_attempts (ip_hash, created_at DESC);