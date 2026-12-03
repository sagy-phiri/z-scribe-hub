import { supabase } from '@/integrations/supabase/client';

/** Verify the current account on the server; email and local storage confer no access. */
export async function canSwitchDatabase(expectedUserId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || data.user.id !== expectedUserId) return false;
    const results = await Promise.all([
      supabase.rpc('has_role', { _user_id: data.user.id, _role: 'admin' }),
      supabase.rpc('has_role', { _user_id: data.user.id, _role: 'super_admin' }),
    ]);
    return results.some(result => !result.error && result.data === true);
  } catch {
    return false;
  }
}