import { useCallback, useEffect, useState } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { rememberSignInEmail } from "@/features/auth/signInPreference";

export type Passkey = { id: string; device_name: string; created_at: string; last_used_at: string | null };

const call = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("passkey", { body });
  if (error) {
    let msg = "Something went wrong. Please try again.";
    let code: string | undefined;
    try {
      const ctx = await (error as any).context?.json?.();
      if (ctx?.error) msg = ctx.error;
      code = ctx?.code;
    } catch { /* ignore */ }
    const err = new Error(msg) as Error & { code?: string };
    err.code = code;
    throw err;
  }
  return data;
};

const isCancel = (e: any) => e?.name === "NotAllowedError" || e?.name === "AbortError";

const QUICK_KEY = "zscribe_quick_user";
export type QuickUser = { name: string; email: string };
export const getQuickUser = (): QuickUser | null => {
  try { return JSON.parse(localStorage.getItem(QUICK_KEY) || "null"); } catch { return null; }
};
export const forgetQuickUser = () => localStorage.removeItem(QUICK_KEY);
const rememberQuickUser = async () => {
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u?.email) return;
  const name = ((u.user_metadata?.full_name as string) || "").split(" ")[0] || "Student";
  rememberSignInEmail(u.email);
  localStorage.setItem(QUICK_KEY, JSON.stringify({ name, email: u.email }));
};

export const passkeysSupported = () => typeof window !== "undefined" && browserSupportsWebAuthn();

/** What the device's own unlock prompt is most likely called. */
export function deviceUnlockKind(): "face" | "fingerprint" | "pin" {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "face";
  if (/Android|Macintosh|Mac OS/.test(ua)) return "fingerprint";
  if (/Windows/.test(ua)) return "face";
  return "pin";
}
export const UNLOCK_LABEL = { face: "Face ID / face unlock", fingerprint: "fingerprint", pin: "device PIN" } as const;

/** Relying-party ID the passkey function uses for this site. */
export const currentRpId = () => {
  const h = window.location.hostname;
  return h === "zscribe.app" || h === "www.zscribe.app" ? "zscribe.app" : h;
};

export function guessDeviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android phone";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  return "My device";
}

/** Sign in with a passkey. Returns true on success, false if the user cancelled. */
export async function signInWithPasskey(): Promise<boolean> {
  const { options, challengeId } = await call({ action: "login-options" });
  let response;
  try {
    response = await startAuthentication({ optionsJSON: options });
  } catch (e) {
    if (isCancel(e)) return false;
    throw new Error("Your device couldn't use a passkey. Try email sign-in instead.");
  }
  const { tokenHash } = await call({ action: "login-verify", challengeId, response });
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) throw new Error("Couldn't finish signing in. Please try again.");
  await rememberQuickUser();
  return true;
}

export async function hasPasskeyHere(): Promise<boolean> {
  const { count, error } = await (supabase.from as any)("user_passkeys")
    .select("id", { count: "exact", head: true }).eq("rp_id", currentRpId());
  if (error) throw new Error("Couldn't check for a passkey on this device.");
  return (count ?? 0) > 0;
}

export function usePasskeys() {
  const { user } = useAuth();
  const [passkeys, setPasskeys] = useState<Passkey[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await (supabase.from as any)("user_passkeys")
      .select("id, device_name, created_at, last_used_at")
      .order("created_at", { ascending: false });
    setPasskeys((data as Passkey[]) || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const add = async (deviceName: string): Promise<boolean> => {
    const { options, challengeId } = await call({ action: "register-options" });
    let response;
    try {
      response = await startRegistration({ optionsJSON: options });
    } catch (e: any) {
      if (isCancel(e)) return false;
      if (e?.name === "InvalidStateError") throw new Error("This device already has a passkey for your account.");
      throw new Error("Your device couldn't create a passkey.");
    }
    await call({ action: "register-verify", challengeId, response, deviceName });
    await rememberQuickUser();
    await refresh();
    return true;
  };

  const rename = async (id: string, name: string) => {
    const { error } = await (supabase.from as any)("user_passkeys").update({ device_name: name.trim().slice(0, 60) }).eq("id", id);
    if (error) throw new Error("Couldn't rename this passkey.");
    await refresh();
  };

  const remove = async (id: string) => {
    const { error } = await (supabase.from as any)("user_passkeys").delete().eq("id", id);
    if (error) throw new Error("Couldn't remove this passkey.");
    await refresh();
  };

  return { passkeys, loading, add, rename, remove, refresh };
}
