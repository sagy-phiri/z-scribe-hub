import { useEffect, useState } from "react";
import { KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { hasPasskeyHere } from "@/hooks/usePasskeys";
import {
  getPreferredSignInMethod,
  savePreferredSignInMethod,
  type PreferredSignInMethod,
} from "@/features/auth/signInPreference";
import { callAuthPin } from "@/features/auth/pinAuth";

const AuthMethodsManager = () => {
  const { user } = useAuth();
  const [preferred, setPreferred] = useState<PreferredSignInMethod>("password");
  const [hasPin, setHasPin] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  useEffect(() => {
    if (!user?.email) return;
    let active = true;
    setPreferred(getPreferredSignInMethod(user.email));
    setLoading(true);
    setLoadError(false);
    void (async () => {
      try {
        const [pinStatus, passkeyStatus] = await Promise.all([
          callAuthPin<{ hasPin: boolean }>({ action: "status" }),
          hasPasskeyHere(),
        ]);
        if (active) {
          setHasPin(pinStatus.hasPin);
          setHasPasskey(passkeyStatus);
        }
      } catch (error) {
        if (active) {
          setLoadError(true);
          toast.error(error instanceof Error ? error.message : "Couldn't load your sign-in methods.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.email]);

  const choosePreferred = (method: PreferredSignInMethod) => {
    if (!user?.email) return;
    try {
      savePreferredSignInMethod(user.email, method);
      setPreferred(method);
      toast.success("Preferred sign-in method saved on this device.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save your preference.");
    }
  };

  const savePin = async () => {
    if (!/^\d{4}$/.test(pin)) return toast.error("Enter a 4-digit PIN.");
    if (pin !== confirmPin) return toast.error("The PINs don't match.");
    setSaving(true);
    try {
      await callAuthPin<{ ok: boolean }>({ action: "set-pin", pin });
      setHasPin(true);
      setPin("");
      setConfirmPin("");
      toast.success(hasPin ? "PIN updated." : "PIN sign-in enabled.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save your PIN.");
    } finally {
      setSaving(false);
    }
  };

  const removePin = async () => {
    if (!confirm("Remove your Z-Scribe sign-in PIN?")) return;
    setSaving(true);
    try {
      await callAuthPin<{ ok: boolean }>({ action: "remove-pin" });
      setHasPin(false);
      if (preferred === "pin") choosePreferred("password");
      toast.success("PIN removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove your PIN.");
    } finally {
      setSaving(false);
    }
  };

  const options: { value: PreferredSignInMethod; label: string; detail: string; available: boolean }[] = [
    { value: "password", label: "Password", detail: "Your account password", available: true },
    { value: "pin", label: "PIN + email code", detail: "Your 4-digit PIN and a code sent to your email", available: hasPin },
    { value: "passkey", label: "Passkey", detail: "Face, fingerprint, or device unlock when supported", available: hasPasskey },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-xl border border-primary/15 bg-primary/5 p-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
        <p className="text-[12px] text-muted-foreground">
          Your session stays active when you reopen the app. PIN sign-in is only used when you need to sign in again, and always includes an email code.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-[12px] font-semibold text-foreground">Preferred method on this device</p>
        {loadError && <p role="alert" className="text-xs text-destructive">Couldn't load your current sign-in methods. Refresh Settings and try again.</p>}
        <div className="space-y-2">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => choosePreferred(option.value)}
              disabled={loading || loadError || !option.available}
              aria-pressed={preferred === option.value}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                preferred === option.value ? "border-primary bg-primary/5" : "border-border bg-background"
              }`}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${preferred === option.value ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>
                {option.value === "passkey" ? <KeyRound className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-semibold text-foreground">{option.label}</span>
                <span className="block text-[10px] text-muted-foreground">{option.detail}</span>
              </span>
              <span className={`h-4 w-4 rounded-full border ${preferred === option.value ? "border-[5px] border-primary" : "border-border"}`} />
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground">This preference is saved in this browser. You can still choose another available method when signing in.</p>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div>
          <p className="text-[12px] font-semibold text-foreground">{hasPin ? "Change your sign-in PIN" : "Create a sign-in PIN"}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">Four digits, followed by a one-time email code when signing in on a new session.</p>
        </div>
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground">New 4-digit PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            pattern="[0-9]{4}"
            maxLength={4}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm tracking-[0.3em] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground">Confirm PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            pattern="[0-9]{4}"
            maxLength={4}
            value={confirmPin}
            onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm tracking-[0.3em] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={savePin}
            disabled={saving || loading || loadError || pin.length !== 4 || confirmPin.length !== 4}
            className="min-h-10 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {saving ? "Saving..." : hasPin ? "Update PIN" : "Enable PIN sign-in"}
          </button>
          {hasPin && (
            <button
              type="button"
              onClick={removePin}
              disabled={saving || loading || loadError}
              className="min-h-10 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
            >
              Remove PIN
            </button>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground">
          PINs are stored as keyed hashes, never as plain text. Re-enter your account password or passkey if asked to re-authenticate before changing it.
        </p>
      </div>
    </div>
  );
};

export default AuthMethodsManager;
