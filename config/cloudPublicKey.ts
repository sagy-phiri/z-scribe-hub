// Public browser credential, not a service-role or private API key.
const CLOUD_PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpjeXdjc2tvbXdodXF0bWZ2d21mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyNjQyODYsImV4cCI6MjA4OTg0MDI4Nn0.YNE6tq1j6OxZqThaIF6zZCp6Mvnqlgo6Ekht5mPko2Y';

export function resolveCloudPublicKey(env: Record<string, string | undefined>): string {
  return env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
    || env.VITE_SUPABASE_ANON_KEY?.trim()
    || CLOUD_PUBLIC_KEY;
}