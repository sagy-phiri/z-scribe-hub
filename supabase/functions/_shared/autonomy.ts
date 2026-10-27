import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type AutonomousKind = 'questions' | 'summaries' | 'videos' | 'diagrams';
export function autonomousAllowed(settings: Record<string, unknown> | null, kind: AutonomousKind) {
  const flags = { questions: 'auto_question_generation_enabled', summaries: 'auto_summary_generation_enabled', videos: 'auto_video_generation_enabled', diagrams: 'auto_diagram_generation_enabled' };
  return settings?.ai_enabled === true && settings.autonomous_generation_enabled === true && settings[flags[kind]] === true;
}
export async function canRunAutonomous(db: SupabaseClient, kind: AutonomousKind) {
  const { data, error } = await db.from('ai_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('Could not read autonomous settings; background work has not started.');
  return autonomousAllowed(data, kind);
}