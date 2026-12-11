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

## Android app

The app is packaged with Capacitor and loads `https://zscribe.app`, so website
deployments appear the next time the app opens without reinstalling it. Install the
refreshed APK once to enable this; signing in again may be necessary because the app
now uses the website's storage origin. Android asks permission before enabling
Firebase notifications; users can change that permission in Android settings. The
Android back button navigates back through the app before closing it. Update alerts
are sent after successful production deployments; GitHub Actions needs the Firebase
service-account key in the `FCM_SERVICE_ACCOUNT_JSON` repository secret.

To build locally, install the Android SDK (API 36) and Java 21, then run:

```sh
npm ci
npm run android:debug
```

The installable debug APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`. To sideload it, copy the APK
to the phone, open it, and allow that file app to install unknown apps if Android
prompts. The **Build Android APK** workflow uploads an artifact and publishes the
latest APK at
[`Z-Scribe.apk`](https://github.com/sagy-phiri/z-scribe-hub/releases/latest/download/Z-Scribe.apk).
Debug APKs are suitable for testing and personal sideloading; public distribution
requires a stable release signing key and mobile auth redirect configuration.

The initial owner account is not created by the migrations. After signing up and
confirming your account, grant it admin access in the Supabase SQL Editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'::app_role
FROM public.profiles
WHERE lower(email) = lower('your-sign-in-email')
ON CONFLICT (user_id, role) DO NOTHING;
```
