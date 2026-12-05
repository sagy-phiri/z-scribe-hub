// Pin this deployment to the existing external database. The generated client
// already fails over to that target when both Cloud browser keys are absent.
export function externalDatabaseDefines(): Record<string, string> {
  return {
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(''),
  };
}