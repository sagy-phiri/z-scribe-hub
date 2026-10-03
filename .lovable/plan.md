# Passkey sign-in for Z-Scribe

Students can sign in with Face ID, fingerprint or device PIN. Email sign-in stays available, both alongside passkeys and as the recovery path. Biometric data and PINs never leave the device; the app only stores each passkey's public key.

## What students will see

- **Sign-in page:** a new "Sign in with a passkey" button at the top. It opens the device's own prompt (Face ID, fingerprint or PIN), then goes straight to the Hub. If the device has no passkey, a short message points the student to email sign-in.
- **Settings > Password & security > Passkeys:**
  - Add a passkey on this device. Adding one first requires a recent sign-in.
  - See saved passkeys, each with a device name and the date it was last used.
  - Rename or remove a passkey.
- **After an email sign-in:** a one-time suggestion to set up a passkey, which can be dismissed.
- **Recovery:** if a student loses their device, they sign in with email or a password reset, then remove the old passkey and add a new one.

## Security rules

- The passkey is tied to the zscribe.app domain, so other sites cannot use it.
- Every passkey prompt uses a fresh, one-time challenge that expires after 5 minutes.
- Adding a passkey requires a sign-in from the last 10 minutes.
- The sign-in counter is checked to catch copied passkeys.
- Adding or removing a passkey triggers a confirmation email to the student.
- Too many failed attempts from one place are temporarily blocked.

## Technical details

- **Data**
  - A new `user_passkeys` table stores: `user_id`, credential id, public key, counter, device name, transports, created date and last-used date.
  - A new `webauthn_challenges` table holds the one-time challenges and is only accessible from the server.
  - Both tables have row-level security. Students can read and delete only their own passkeys and cannot insert rows directly.
- **Server functions** (built with `@simplewebauthn/server`):
  - `passkey-register-options` and `passkey-register-verify`: require a signed-in student and a recent sign-in.
  - `passkey-login-options` and `passkey-login-verify`: on success, the server creates a single-use sign-in token for that account. The browser exchanges it for a normal session, so the existing auth, permissions and sign-out keep working unchanged.
- **Frontend**
  - `@simplewebauthn/browser` handles the device prompts.
  - A new `usePasskeys` hook holds the passkey logic.
  - A new `PasskeyManager` component goes in Settings; the passkey button is added to `Auth.tsx`.
- **Allowed sites:** zscribe.app, www.zscribe.app, the published lovable.app address, and the preview site (preview passkeys are separate from live ones).
- **Testing:** check that sign-in works on a phone and on a laptop, and that a passkey created on another site is rejected.
