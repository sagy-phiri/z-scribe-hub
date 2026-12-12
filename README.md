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

The Android app bundles the web UI in a native Capacitor shell and does not redirect
launches to the website. Backend features require an internet connection. Android
asks permission before enabling Firebase notifications; users can change that
permission in Android settings. The app does not install updates automatically.
When a new signed APK is published, installed apps receive a push notification with
a link to download it. GitHub Actions needs the Android signing secrets and Firebase
service-account key (`FCM_SERVICE_ACCOUNT_JSON`) configured to publish the APK and
send update notifications.

To build locally, install the Android SDK (API 36) and Java 21, then run:

```sh
npm ci
npm run android:debug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk` for
local testing. The **Build Android APK** workflow always uploads a debug artifact;
when the signing secrets below are configured, it also builds a signed release APK
and publishes the latest APK at
[`Z-Scribe.apk`](https://github.com/sagy-phiri/z-scribe-hub/releases/latest/download/Z-Scribe.apk).
Without the Android signing secrets, no public release or update notification is sent.

Before the first workflow build, create a long-lived Android signing key and add
these repository Actions secrets under **Settings → Secrets and variables → Actions**:

- `ANDROID_SIGNING_KEYSTORE_BASE64`: Base64-encoded `.jks` keystore.
- `ANDROID_SIGNING_STORE_PASSWORD`: Keystore password.
- `ANDROID_SIGNING_KEY_ALIAS`: The alias used when creating the key.
- `ANDROID_SIGNING_KEY_PASSWORD`: The key password.

For example, create a key locally with
`keytool -genkeypair -v -keystore zscribe-release.jks -alias zscribe -keyalg RSA -keysize 2048 -validity 10000`.
On Linux, encode it without line breaks using `base64 -w 0 zscribe-release.jks`;
on macOS, use `base64 < zscribe-release.jks | tr -d '\n'`; on PowerShell, use
`[Convert]::ToBase64String([IO.File]::ReadAllBytes("zscribe-release.jks"))`.
Store the keystore and passwords securely and never commit them. Back up the
keystore: every future update must use the same key.

The first APK signed with this key cannot update an older debug-signed install;
uninstall the old app once, then install the new APK. Uninstalling may remove
device-local app data. Later releases signed with the same key install as updates.
Allow `https://localhost/**`, `com.zscribe.studyhub://auth/callback`, and
`com.zscribe.studyhub://reset-password/` in Supabase Auth's redirect URL allowlist.
The custom scheme returns email verification, password reset, and OAuth flows to
the bundled Android app.

The initial owner account is not created by the migrations. After signing up and
confirming your account, grant it admin access in the Supabase SQL Editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'::app_role
FROM public.profiles
WHERE lower(email) = lower('your-sign-in-email')
ON CONFLICT (user_id, role) DO NOTHING;
```
