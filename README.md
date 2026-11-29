# Z-Scribe Study Hub

## Connect your Supabase project

The browser app uses the Supabase project URL and publishable (or legacy anon) key
from local environment variables. Never put a service-role key or database password
in a `VITE_` variable or commit either one.

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` to `https://ofxmyiyepfnkohmmvsng.supabase.co`,
   and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) to the
   project's public client key.
3. Install dependencies with `npm install`, then start the app with `npm run dev`.

`.env.local` is ignored by Git. Supabase CLI commands use the project reference in
`supabase/config.toml`:

```powershell
npx supabase login
npx supabase link --project-ref ofxmyiyepfnkohmmvsng
npx supabase db push
```

Only run `db push` against a project you intend to initialize or update. For a fresh
project, this applies the checked-in migrations. If the project already has tables
or data, back it up and inspect its schema first; the migrations may conflict with
existing objects. Configure Auth URL allowlists, deploy the Edge Functions you use,
and set their required server-side secrets in the Supabase Dashboard before relying
on those features.

For `zscribe.app`, configure Supabase Auth with Site URL `https://zscribe.app` and
redirect URLs `https://zscribe.app/**`, `https://www.zscribe.app/**`,
`https://*.lovable.app/**`, `http://localhost:5173/**`, and
`http://localhost:8080/**`. Enable Email/Password and configure any OAuth providers
in Supabase Auth. The provider console callback URL is
`https://ofxmyiyepfnkohmmvsng.supabase.co/auth/v1/callback`.

For Vercel, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or
`VITE_SUPABASE_ANON_KEY`) in the deployment environment. `vercel.json` rewrites
client-side routes to the SPA entry point.

The initial owner account is not created by the migrations. After signing up and
confirming your account, grant it admin access in the Supabase SQL Editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'::app_role
FROM public.profiles
WHERE lower(email) = lower('your-sign-in-email')
ON CONFLICT (user_id, role) DO NOTHING;
```
