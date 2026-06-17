CREATE TABLE public.daily_quotes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  quote TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.daily_quotes TO anon, authenticated;
GRANT ALL ON public.daily_quotes TO service_role;
ALTER TABLE public.daily_quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Quotes are readable by everyone" ON public.daily_quotes FOR SELECT USING (true);
CREATE POLICY "Admins manage quotes" ON public.daily_quotes FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.daily_quotes (quote, author, category) VALUES
('Education is the most powerful weapon which you can use to change the world.', 'Nelson Mandela', 'education'),
('It always seems impossible until it''s done.', 'Nelson Mandela', 'perseverance'),
('The future belongs to those who prepare for it today.', 'Malcolm X', 'preparation'),
('Success is the sum of small efforts repeated day after day.', 'Robert Collier', 'discipline'),
('The beautiful thing about learning is that no one can take it away from you.', 'B.B. King', 'learning'),
('Don''t watch the clock; do what it does. Keep going.', 'Sam Levenson', 'persistence'),
('The expert in anything was once a beginner.', 'Helen Hayes', 'growth'),
('Strive for progress, not perfection.', 'Unknown', 'mindset'),
('Knowledge is power. Information is liberating.', 'Kofi Annan', 'knowledge'),
('Believe you can and you''re halfway there.', 'Theodore Roosevelt', 'confidence'),
('Push yourself, because no one else is going to do it for you.', 'Unknown', 'motivation'),
('A little progress each day adds up to big results.', 'Satya Nani', 'growth'),
('Your only limit is you.', 'Unknown', 'mindset'),
('Dreams don''t work unless you do.', 'John C. Maxwell', 'action'),
('The harder you work for something, the greater you''ll feel when you achieve it.', 'Unknown', 'effort');