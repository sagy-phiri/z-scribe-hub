// Passkey (WebAuthn) registration + sign-in.
// Only public keys are stored. Biometrics/PINs never leave the device.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13";
import { isoBase64URL } from "npm:@simplewebauthn/server@13/helpers";
import { z } from "npm:zod@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const RP_NAME = "Z-Scribe Study Hub";
const RECENT_SIGNIN_MS = 10 * 60 * 1000;
const RATE_WINDOW_MIN = 10;
const RATE_MAX = 30;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Map the calling origin to an allowed relying-party ID. */
function resolveRp(origin: string | null): { rpID: string; origin: string } | null {
  if (!origin) return null;
  let host: string;
  try { host = new URL(origin).hostname; } catch { return null; }
  if (host === "zscribe.app" || host === "www.zscribe.app") return { rpID: "zscribe.app", origin };
  if (host === "z-scribe-hub.lovable.app") return { rpID: host, origin };
  if (host.endsWith(".lovable.app") && host.includes("3900cf26-5dc3-46f7-934f-5b574659500a")) return { rpID: host, origin };
  if (host.endsWith(".lovableproject.com") && host.includes("3900cf26-5dc3-46f7-934f-5b574659500a")) return { rpID: host, origin };
  if (host === "localhost") return { rpID: host, origin };
  return null;
}

async function getUser(req: Request) {
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } } });
  const { data } = await client.auth.getUser();
  return data.user ?? null;
}

async function rateLimited(ip: string) {
  const since = new Date(Date.now() - RATE_WINDOW_MIN * 60_000).toISOString();
  const { count } = await admin.from("webauthn_challenges").select("id", { count: "exact", head: true })
    .eq("ip", ip).gte("created_at", since);
  return (count ?? 0) >= RATE_MAX;
}

async function takeChallenge(id: string, kind: string, rpID: string, userId?: string) {
  const { data } = await admin.from("webauthn_challenges").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  await admin.from("webauthn_challenges").delete().eq("id", id); // single use
  if (data.kind !== kind || data.rp_id !== rpID) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  if (userId && data.user_id !== userId) return null;
  return data.challenge as string;
}

const Body = z.object({
  action: z.enum(["register-options", "register-verify", "login-options", "login-verify"]),
  challengeId: z.string().uuid().optional(),
  response: z.any().optional(),
  deviceName: z.string().trim().max(60).optional(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const rp = resolveRp(req.headers.get("origin"));
  if (!rp) return json({ error: "Passkeys aren't available on this site." }, 400);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { action, challengeId, response, deviceName } = parsed.data;
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";

  // Opportunistic cleanup of expired challenges.
  admin.from("webauthn_challenges").delete().lt("expires_at", new Date().toISOString()).then(() => {});

  try {
    if (action === "register-options" || action === "register-verify") {
      const user = await getUser(req);
      if (!user) return json({ error: "Please sign in first." }, 401);
      const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
      if (Date.now() - lastSignIn > RECENT_SIGNIN_MS) {
        return json({ error: "For your safety, sign out and sign in again before adding a passkey.", code: "reauth_required" }, 403);
      }

      if (action === "register-options") {
        if (await rateLimited(ip)) return json({ error: "Too many attempts. Try again in a few minutes." }, 429);
        const { data: existing } = await admin.from("user_passkeys").select("credential_id, transports")
          .eq("user_id", user.id).eq("rp_id", rp.rpID);
        const options = await generateRegistrationOptions({
          rpName: RP_NAME,
          rpID: rp.rpID,
          userName: user.email ?? user.id,
          userDisplayName: (user.user_metadata?.full_name as string) || user.email || "Student",
          userID: new TextEncoder().encode(user.id),
          attestationType: "none",
          excludeCredentials: (existing ?? []).map((c) => ({ id: c.credential_id, transports: c.transports as any })),
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
        });
        const { data: ch, error } = await admin.from("webauthn_challenges")
          .insert({ user_id: user.id, challenge: options.challenge, kind: "register", rp_id: rp.rpID, ip })
          .select("id").single();
        if (error) throw error;
        return json({ options, challengeId: ch.id });
      }

      if (!challengeId || !response) return json({ error: "Invalid request" }, 400);
      const expectedChallenge = await takeChallenge(challengeId, "register", rp.rpID, user.id);
      if (!expectedChallenge) return json({ error: "This request expired. Please try again." }, 400);
      const v = await verifyRegistrationResponse({
        response, expectedChallenge, expectedOrigin: rp.origin, expectedRPID: rp.rpID, requireUserVerification: true,
      });
      if (!v.verified || !v.registrationInfo) return json({ error: "Couldn't verify this passkey." }, 400);
      const cred = v.registrationInfo.credential;
      const { error } = await admin.from("user_passkeys").insert({
        user_id: user.id,
        credential_id: cred.id,
        public_key: isoBase64URL.fromBuffer(cred.publicKey),
        counter: cred.counter,
        transports: cred.transports ?? [],
        device_name: deviceName || "My device",
        rp_id: rp.rpID,
      });
      if (error) return json({ error: "This passkey is already saved." }, 409);
      return json({ ok: true });
    }

    if (action === "login-options") {
      if (await rateLimited(ip)) return json({ error: "Too many attempts. Try again in a few minutes." }, 429);
      const options = await generateAuthenticationOptions({ rpID: rp.rpID, userVerification: "required" });
      const { data: ch, error } = await admin.from("webauthn_challenges")
        .insert({ challenge: options.challenge, kind: "login", rp_id: rp.rpID, ip }).select("id").single();
      if (error) throw error;
      return json({ options, challengeId: ch.id });
    }

    // login-verify
    if (!challengeId || !response?.id) return json({ error: "Invalid request" }, 400);
    const expectedChallenge = await takeChallenge(challengeId, "login", rp.rpID);
    if (!expectedChallenge) return json({ error: "This request expired. Please try again." }, 400);
    const { data: pk } = await admin.from("user_passkeys").select("*")
      .eq("credential_id", response.id).eq("rp_id", rp.rpID).maybeSingle();
    if (!pk) return json({ error: "This passkey isn't linked to a Z-Scribe account. Sign in with email instead.", code: "unknown_passkey" }, 404);

    const v = await verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: rp.origin, expectedRPID: rp.rpID, requireUserVerification: true,
      credential: { id: pk.credential_id, publicKey: isoBase64URL.toBuffer(pk.public_key), counter: Number(pk.counter), transports: pk.transports },
    });
    if (!v.verified) return json({ error: "Couldn't verify your passkey." }, 401);

    await admin.from("user_passkeys").update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", pk.id);

    const { data: u } = await admin.auth.admin.getUserById(pk.user_id);
    if (!u?.user?.email) return json({ error: "Account not found." }, 404);
    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    if (linkErr || !link?.properties?.hashed_token) throw linkErr ?? new Error("link failed");
    return json({ tokenHash: link.properties.hashed_token });
  } catch (e) {
    console.error("passkey error", action, e);
    return json({ error: "Passkey check failed. Please try again or use email." }, 400);
  }
});
