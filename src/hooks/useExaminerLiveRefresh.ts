import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useExaminerLiveRefresh(refresh: () => void | Promise<void>, enabled = true) {
  const callback = useRef(refresh);
  callback.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try { await callback.current(); } finally { busy = false; }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 500);
    };
    const channel = supabase.channel(`examiner-coverage-${crypto.randomUUID()}`);
    for (const table of ['assessment_objects', 'assessment_questions', 'question_generation_jobs', 'autonomous_engine_state']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    }
    channel.subscribe();
    const poll = setInterval(run, 5000);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearInterval(poll);
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
      void supabase.removeChannel(channel);
    };
  }, [enabled]);
}