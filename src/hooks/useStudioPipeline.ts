import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useExaminerLiveRefresh } from '@/hooks/useExaminerLiveRefresh';
import type { Tables } from '@/integrations/supabase/types';
import { toast } from 'sonner';

export type StudioPoint = Tables<'syllabus_content_points'> & { questions: number; target: number; reserved: number };
export function useStudioPipeline(enabled: boolean) {
  const [state, setState] = useState<Tables<'autonomous_engine_state'> | null>(null);
  const [points, setPoints] = useState<StudioPoint[]>([]);
  const [jobs, setJobs] = useState<Tables<'question_generation_jobs'>[]>([]);
  const [recent, setRecent] = useState<Tables<'assessment_objects'>[]>([]);
  const [error, setError] = useState('');
  const [changing, setChanging] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const load = useCallback(async () => {
    try {
      const [s, objectives, coverage, queue, assessments, settings] = await Promise.all([
        supabase.from('autonomous_engine_state').select('*').eq('id', 1).maybeSingle(),
        supabase.from('syllabus_content_points').select('*').eq('subject_key', 'mathematics').eq('is_active', true).order('sort_order').range(0, 999),
        supabase.from('question_objective_coverage').select('*').eq('subject_key', 'mathematics').range(0, 999),
        supabase.from('question_generation_jobs').select('*').in('stage', ['blueprint', 'assess', 'qa']).in('status', ['pending', 'running', 'processing', 'retry', 'failed']).order('updated_at', { ascending: false }).limit(20),
        supabase.from('assessment_objects').select('*').eq('subject', 'mathematics').order('created_at', { ascending: false }).limit(12),
        supabase.from('ai_settings').select('*').eq('id', 1).maybeSingle(),
      ]);
      for (const r of [s, objectives, coverage, queue, assessments]) if (r.error) throw r.error;
      if (!s.data) throw new Error('The autonomous engine is not configured yet.');
      const byId = new Map((coverage.data ?? []).map(c => [c.content_point_id, c]));
      const cfg = settings.data as Record<string, unknown> | null;
      const allowed = !cfg || (cfg.ai_enabled !== false && cfg.autonomous_generation_enabled !== false && cfg.auto_question_generation_enabled !== false);
      setState(allowed ? s.data : { ...s.data, running: false, paused_reason: s.data.paused_reason ?? 'Paused by AI Settings' });
      setPoints((objectives.data ?? []).map(p => { const c = byId.get(p.id); return { ...p, questions: c?.questions_count ?? 0, target: c?.target_count ?? p.coverage_target, reserved: c?.reserved_count ?? 0 }; }));
      setJobs(queue.data ?? []); setRecent(assessments.data ?? []); setError(''); setLoadedAt(new Date());
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read live engine activity.'); }
  }, []);
  useExaminerLiveRefresh(load, enabled);
  useEffect(() => { if (enabled) void load(); }, [enabled, load]);
  const configure = async (on: boolean, target: string | null) => {
    if (!enabled || changing || !state) return;
    setChanging(true);
    try {
      const { error: settingsError } = await supabase.from("ai_settings").update({ auto_question_generation_enabled: on, ...(on ? { autonomous_generation_enabled: true } : {}) }).eq("id", 1);
      if (settingsError) throw settingsError;
      const { data, error: updateError } = await supabase.from('autonomous_engine_state').update({ running: on, continuous_generation: on, generation_target_subject: target, paused_reason: on ? null : 'Paused in Questions Studio', updated_at: new Date().toISOString() }).eq('id', 1).select('*').single();
      if (updateError) throw updateError;
      setState(data);
      toast.success(on ? 'Autonomous mode enabled' : 'Autonomous mode paused', { description: on ? 'The loop rotates through unmet objectives within the selected target.' : 'Any in-flight request can finish; no new loop will start.' });
      if (on) {
        const result = await supabase.functions.invoke('autonomous-orchestrator', { body: { chained: true } });
        if (result.error || result.data?.ok === false) throw new Error(result.data?.error || 'Mode saved, but generation could not start now. The scheduled tick will retry.');
      }
      await load();
    } catch (e) { toast.error('Could not update autonomous activity', { description: e instanceof Error ? e.message : 'Please try again.' }); }
    finally { setChanging(false); }
  };
  return { state, points, jobs, recent, error, changing, loadedAt, load, configure };
}