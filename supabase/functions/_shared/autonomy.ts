import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { autonomousAllowed, type AutonomousKind } from './autonomy-policy.ts';
export async function canRunAutonomous(db: SupabaseClient, kind: AutonomousKind) {
  const { data, error } = await db.from('ai_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('Could not read autonomous settings; background work has not started.');
  return autonomousAllowed(data, kind);
}