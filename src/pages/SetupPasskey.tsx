import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Fingerprint, ScanFace, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Seo from "@/components/Seo";
import { useAuth } from "@/hooks/useAuth";
import { usePasskeys, guessDeviceName, deviceUnlockKind, UNLOCK_LABEL, passkeysSupported } from "@/hooks/usePasskeys";
import ZScribeLogo from "@/components/ZScribeLogo";

const PASSKEY_SKIPPED_KEY = "zscribe_passkey_skipped:";

const SetupPasskey = () => {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { add } = usePasskeys();
  const [busy, setBusy] = useState(false);
  const rawNext = params.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && rawNext !== "/setup-passkey" ? rawNext : "/dashboard";

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (!passkeysSupported()) return <Navigate to={next} replace />;

  const kind = deviceUnlockKind();
  const Icon = kind === "face" ? ScanFace : kind === "fingerprint" ? Fingerprint : KeyRound;

  const setup = async () => {
    setBusy(true);
    try {
      const ok = await add(guessDeviceName());
      if (ok) {
        localStorage.removeItem(`${PASSKEY_SKIPPED_KEY}${user.id}`);
        window.dispatchEvent(new Event("zscribe:passkey-added"));
        toast.success("All set! Next time just unlock with your device.");
        navigate(next, { replace: true });
      }
    } catch (e: any) {
      if (e?.code === "reauth_required") {
        toast.error("Please sign in again to finish setting up.");
        await signOut();
        navigate("/auth", { replace: true });
      } else if (/already has a passkey/i.test(e?.message || "")) {
        localStorage.removeItem(`${PASSKEY_SKIPPED_KEY}${user.id}`);
        window.dispatchEvent(new Event("zscribe:passkey-added"));
        navigate(next, { replace: true });
      } else {
        toast.error(e.message || "Couldn't set up your passkey. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-background flex items-center justify-center px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Seo title="Secure your account | Z-Scribe" description="Set up quick, secure sign-in for Z-Scribe Study Hub." path="/setup-passkey" />
      <div className="w-full max-w-sm text-center">
        <div className="mb-6 flex justify-center">
          <ZScribeLogo size={56} linkTo={null} />
        </div>
        <h1 className="text-2xl font-heading font-bold text-foreground">One last step</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Set up your {UNLOCK_LABEL[kind]} so you can get into Z-Scribe with one tap next time.
        </p>

        <button
          onClick={setup}
          disabled={busy}
          aria-label={`Set up ${UNLOCK_LABEL[kind]}`}
          className="mx-auto mt-10 flex h-32 w-32 items-center justify-center rounded-full bg-primary/10 border-2 border-primary/30 text-primary shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:opacity-70"
        >
          <Icon className={`h-16 w-16 ${busy ? "animate-pulse" : ""}`} strokeWidth={1.5} />
        </button>
        <Button className="w-full mt-8" onClick={setup} disabled={busy}>
          {busy ? "Check your device…" : "Set up now"}
        </Button>

        <p className="mt-6 flex items-start gap-2 text-left text-[11px] text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          Your face, fingerprint and PIN stay on your device. Z-Scribe never sees or stores them.
        </p>

        <button
          onClick={() => {
            localStorage.setItem(`${PASSKEY_SKIPPED_KEY}${user.id}`, "1");
            navigate(next, { replace: true });
          }}
          disabled={busy}
          className="mt-6 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          Skip for now
        </button>

        <button
          onClick={async () => { await signOut(); navigate("/auth", { replace: true }); }}
          className="mt-4 block w-full text-xs text-muted-foreground hover:text-foreground"
        >
          Sign out
        </button>
      </div>
    </main>
  );
};

export default SetupPasskey;
