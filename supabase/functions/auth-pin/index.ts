import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PIN_PEPPER = Deno.env.get("AUTH_PIN_PEPPER");
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const encoder = new TextEncoder();
const RECENT_SIGNIN_MS = 10 * 60 * 1000;
const CODE_TTL_MINUTES = 10;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("set-pin"), pin: z.string().regex(/^\d{4}$/) }),
  z.object({ action: z.literal("remove-pin") }),
  z.object({ action: z.literal("request-code"), email: z.string().trim().email().max(254), pin: z.string().regex(/^\d{4}$/) }),
  z.object({ action: z.literal("verify-code"), challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }),
]);

const json = (body: unknown, status = 200, origin = "") =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
      "Content-Type": "application/json",
    },
  });

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)) return true;
    if (url.protocol !== "https:") return false;
    if (["zscribe.app", "www.zscribe.app", "z-scribe-hub.lovable.app"].includes(url.hostname)) return true;
    return (url.hostname.endsWith(".lovable.app") || url.hostname.endsWith(".lovableproject.com"))
      && url.hostname.includes("3900cf26-5dc3-46f7-934f-5b574659500a");
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown")
    .trim()
    .slice(0, 120);
}

async function hmac(value: string): Promise<string> {
  if (!PIN_PEPPER) throw new Error("AUTH_PIN_PEPPER is not configured");
  const key = await crypto.subtle.importKey("raw", encoder.encode(PIN_PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function equalHash(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function randomHex(bytes: number): string {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomCode(): string {
  const range = 0x1_0000_0000;
  const max = range - (range % 1_000_000);
  let value: number;
  do {
    value = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (value >= max);
  return String(value % 1_000_000).padStart(6, "0");
}

async function consumeRateLimit(scope: string, value: string, limit: number, windowSeconds: number): Promise<boolean> {
  const keyHash = await hmac(`rate:v1:${scope}:${value}`);
  const { data, error } = await admin.rpc("consume_auth_pin_rate_limit", {
    p_key_hash: keyHash,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  return data === true;
}

async function getAuthenticatedUser(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authorization } } });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}

function isRecentSignIn(lastSignInAt: string | null | undefined): boolean {
  const time = lastSignInAt ? new Date(lastSignInAt).getTime() : 0;
  return Number.isFinite(time) && Date.now() - time <= RECENT_SIGNIN_MS;
}

function isWeakPin(pin: string): boolean {
  return /^(\d)\1{3}$/.test(pin) || pin === "1234" || pin === "4321";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (!isAllowedOrigin(origin)) return json({ error: "This site is not allowed to use PIN sign-in." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin, "Vary": "Origin" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!PIN_PEPPER) return json({ error: "PIN sign-in is temporarily unavailable." }, 503, origin);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Invalid request." }, 400, origin);
  const body = parsed.data;

  try {
    if (body.action === "request-code") {
      const email = body.email.trim().toLowerCase();
      const ip = getClientIp(req);
      const ipAllowed = await consumeRateLimit("request-ip", ip, 20, 15 * 60);
      const emailAllowed = await consumeRateLimit("request-email", email, 5, 15 * 60);
      if (!ipAllowed || !emailAllowed) return json({ error: "Too many attempts. Please wait and try again." }, 429, origin);

      const { data: users, error: userError } = await admin.rpc("find_auth_user_for_pin", { p_email: email });
      if (userError) throw userError;
      const user = users?.[0] as { user_id: string; email: string } | undefined;
      const pinRecord = user
        ? await admin.from("account_signin_pins").select("pin_salt, pin_hash").eq("user_id", user.user_id).maybeSingle()
        : { data: null, error: null };
      if (pinRecord.error) throw pinRecord.error;

      const salt = pinRecord.data?.pin_salt || "00000000000000000000000000000000";
      const subject = user?.user_id || "00000000-0000-0000-0000-000000000000";
      const candidate = await hmac(`pin:v1:${subject}:${salt}:${body.pin}`);
      if (!user || !pinRecord.data || !equalHash(candidate, pinRecord.data.pin_hash)) {
        return json({ error: "Email or PIN is incorrect." }, 401, origin);
      }

      const challengeId = crypto.randomUUID();
      const code = randomCode();
      const codeHash = await hmac(`code:v1:${user.user_id}:${challengeId}:${code}`);
      const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString();
      const { error: challengeError } = await admin.from("account_signin_pin_challenges").insert({
        id: challengeId,
        user_id: user.user_id,
        email: user.email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });
      if (challengeError) throw challengeError;

      const { data: mail, error: mailError } = await admin.functions.invoke("send-transactional-email", {
        body: {
          templateName: "auth-pin-code",
          recipientEmail: user.email,
          templateData: { code, expiresMinutes: CODE_TTL_MINUTES },
          idempotencyKey: `auth-pin-${challengeId}`,
        },
      });
      if (mailError || mail?.success !== true) {
        const { error: deleteError } = await admin.from("account_signin_pin_challenges").delete().eq("id", challengeId);
        if (deleteError) console.error("Could not clear failed PIN challenge", deleteError);
        throw mailError ?? new Error("Could not queue sign-in code email");
      }

      return json({ challengeId }, 200, origin);
    }

    if (body.action === "verify-code") {
      const ip = getClientIp(req);
      if (!await consumeRateLimit("verify-ip", ip, 30, 15 * 60)) {
        return json({ error: "Too many attempts. Please wait and try again." }, 429, origin);
      }
      const { data: challenge, error: challengeError } = await admin
        .from("account_signin_pin_challenges")
        .select("user_id")
        .eq("id", body.challengeId)
        .maybeSingle();
      if (challengeError) throw challengeError;
      if (!challenge) return json({ error: "This code is invalid or expired. Request a new one." }, 400, origin);

      const codeHash = await hmac(`code:v1:${challenge.user_id}:${body.challengeId}:${body.code}`);
      const { data: verified, error: verifyError } = await admin.rpc("consume_auth_pin_challenge", {
        p_challenge_id: body.challengeId,
        p_code_hash: codeHash,
      });
      if (verifyError) throw verifyError;
      const account = (verified as { user_id: string; email: string }[] | null)?.[0];
      if (!account) return json({ error: "This code is invalid or expired. Request a new one." }, 400, origin);

      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: account.email,
      });
      if (linkError || !link?.properties?.hashed_token) throw linkError ?? new Error("Could not issue sign-in token");
      return json({ tokenHash: link.properties.hashed_token }, 200, origin);
    }

    const user = await getAuthenticatedUser(req);
    if (!user) return json({ error: "Please sign in first." }, 401, origin);

    if (body.action === "status") {
      const { data, error } = await admin.from("account_signin_pins").select("user_id").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return json({ hasPin: Boolean(data) }, 200, origin);
    }

    if (!isRecentSignIn(user.last_sign_in_at)) {
      return json({
        error: "For your safety, sign in again before changing your PIN.",
        code: "reauth_required",
      }, 403, origin);
    }

    if (body.action === "set-pin") {
      if (isWeakPin(body.pin)) return json({ error: "Choose a PIN other than repeated or sequential digits." }, 400, origin);
      const salt = randomHex(16);
      const pinHash = await hmac(`pin:v1:${user.id}:${salt}:${body.pin}`);
      const { error } = await admin.from("account_signin_pins").upsert({
        user_id: user.id,
        pin_salt: salt,
        pin_hash: pinHash,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw error;
      return json({ ok: true }, 200, origin);
    }

    if (body.action === "remove-pin") {
      const { error } = await admin.from("account_signin_pins").delete().eq("user_id", user.id);
      if (error) throw error;
      return json({ ok: true }, 200, origin);
    }

    return json({ error: "Invalid request." }, 400, origin);
  } catch (error) {
    console.error("auth-pin request failed", body.action, error);
    return json({ error: "PIN sign-in failed. Please try again." }, 500, origin);
  }
});
