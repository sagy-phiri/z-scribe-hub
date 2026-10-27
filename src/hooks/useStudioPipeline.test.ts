import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStudioPipeline } from './useStudioPipeline';

const mocks = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], refresh: undefined as (() => Promise<void>) | undefined }));
vi.mock('@/hooks/useExaminerLiveRefresh', () => ({ useExaminerLiveRefresh: (refresh: () => Promise<void>) => { mocks.refresh = refresh; } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const builder = {
      select: () => builder,
      eq: (key: string, value: unknown) => { filters.push(row => row[key] === value); return builder; },
      in: (key: string, values: unknown[]) => { filters.push(row => values.includes(row[key])); return builder; },
      order: () => builder, range: () => builder, limit: () => builder, maybeSingle: () => builder,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null, data: table === 'autonomous_engine_state' ? { running: false } : table === 'question_generation_jobs' ? mocks.rows.filter(row => filters.every(filter => filter(row))) : [] }).then(resolve),
    };
    return builder;
  },
} }));

describe('Questions Studio live queue', () => {
  it('reads newly enqueued question jobs and updates on the live refresh callback', async () => {
    mocks.rows = [
      { id: 'new-question', job_kind: 'question', stage: 'blueprint', status: 'pending' },
      { id: 'legacy-assessment', job_kind: 'assessment', stage: 'qa', status: 'failed' },
      { id: 'unrelated', job_kind: 'question', stage: 'generate', status: 'pending' },
      { id: 'finished', job_kind: 'question', stage: 'qa', status: 'done' },
    ];
    const { result } = renderHook(() => useStudioPipeline(true));
    await waitFor(() => expect(result.current.jobs.map(job => job.id)).toEqual(['new-question', 'legacy-assessment']));
    mocks.rows.push({ id: 'claimed-question', job_kind: 'question', stage: 'assess', status: 'running', content_point_id: 'objective-1' });
    await act(async () => { await mocks.refresh?.(); });
    expect(result.current.jobs.find(job => job.content_point_id === 'objective-1')?.status).toBe('running');
    expect(result.current.state?.running).toBe(false);
  });
});