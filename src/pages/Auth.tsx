import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ZScribeLogo from "@/components/ZScribeLogo";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Fingerprint, ScanFace, KeyRound, Mail, AlertCircle, CheckCircle2, HelpCircle, Eye, EyeOff, ArrowLeft, ArrowRight, ShieldCheck, Loader2 } from "lucide-react";
import Seo from "@/components/Seo";
import { signInWithPasskey, passkeysSupported, getQuickUser, forgetQuickUser, deviceUnlockKind, UNLOCK_LABEL } from "@/hooks/usePasskeys";
import { callAuthPin } from "@/features/auth/pinAuth";
import { getLastSignInEmail, getPreferredSignInMethod, rememberSignInEmail, clearLastSignInEmail, type PreferredSignInMethod } from "@/features/auth/signInPreference";

const friendlyError = (raw: string): string => {
  const m = raw.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "That email or password doesn't look right. Try again or reset your password.";
  if (m.includes("email not confirmed") || m.includes("not verified") || m.includes("not confirmed")) return "Please verify your email before signing in. Check your inbox, spam, or junk folder.";
  if (m.includes("already registered") || m.includes("user already") || m.includes("already exists")) return "An account with this email already exists. Try signing in instead.";
  if (m.includes("password should be") || m.includes("weak")) return "Your password is too short. Use at least 6 characters.";
  if (m.includes("rate") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  return "Something went wrong. Please try again.";
};

const AuthBrand = () => (
  <div className="flex items-center gap-2.5">
    <ZScribeLogo size={34} linkTo={null} />
    <span className="font-heading text-lg font-bold text-foreground">
      Z-Scribe
      <span className="block text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Study Hub</span>
    </span>
  </div>
);

const AuthHeader = ({ onHome }: { onHome: () => void }) => (
  <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 py-6 sm:py-8">
    <AuthBrand />
    <Button variant="ghost" size="sm" onClick={onHome} className="text-muted-foreground">
      <ArrowLeft strokeWidth={1.75} /> Home
    </Button>
  </header>
);

const Auth = () => {
  const [params] = useSearchParams();
  const initialMode = params.get("mode") === "signup" ? false : true;
  const [isLogin, setIsLogin] = useState(initialMode);
  const [email, setEmail] = useState(getLastSignInEmail);
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const rememberMe = true; // stay signed in on this device (30 days)
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);
  const [lovableLoading, setLovableLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [pinLoading, setPinLoading] = useState(false);
  const [pin, setPin] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [pinChallengeId, setPinChallengeId] = useState<string | null>(null);
  const canPasskey = passkeysSupported();
  const [quickUser, setQuickUser] = useState(() => (canPasskey ? getQuickUser() : null));
  const [loginMethod, setLoginMethod] = useState<PreferredSignInMethod>(() => {
    const preferred = getPreferredSignInMethod();
    return preferred === "passkey" && !canPasskey ? "password" : preferred;
  });
  const [quickMode, setQuickMode] = useState(() =>
    canPasskey
      && params.get("mode") !== "signup"
      && (params.get("mode") === "passkey" || getPreferredSignInMethod() === "passkey")
  );

  const switchToEmail = (msg?: string) => {
    if (msg) toast.error(msg);
    if (quickUser) setEmail(quickUser.email);
    setIsLogin(true);
    setQuickMode(false);
    setLoginMethod("password");
    setPinChallengeId(null);
    setPin("");
    setEmailCode("");
  };

  const handlePasskey = async () => {
    setPasskeyLoading(true);
    try {
      localStorage.setItem("zscribe_remember", "1");
      const ok = await signInWithPasskey();
      if (ok) {
        rememberSignInEmail(quickUser?.email || email);
        finishSignIn();
      }
    } catch (e: any) {
      if (quickMode) switchToEmail((e.message || "That didn't work.") + " Sign in with email instead.");
      else toast.error(e.message || "Passkey sign-in failed. Use email instead.");
    } finally {
      setPasskeyLoading(false);
    }
  };
  const navigate = useNavigate();
  const rawNext = params.get("next");
  const safeNext = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;

  const finishSignIn = () => {
    toast.success("Welcome back!");
    const pending = sessionStorage.getItem("pending_buddy_code");
    if (safeNext) navigate(safeNext);
    else if (pending) {
      sessionStorage.removeItem("pending_buddy_code");
      navigate(`/buddy/${pending}`);
    } else navigate("/dashboard");
  };

  const requestPinEmailCode = async () => {
    if (!email.trim()) {
      toast.error("Enter your email address first.");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      toast.error("Enter your 4-digit PIN.");
      return;
    }
    setPinLoading(true);
    try {
      const result = await callAuthPin<{ challengeId: string }>({
        action: "request-code",
        email,
        pin,
      });
      setPinChallengeId(result.challengeId);
      setEmailCode("");
      toast.success("If the email and PIN match, a verification code is on its way.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't request a sign-in code.");
    } finally {
      setPinLoading(false);
    }
  };

  const handlePinSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pinChallengeId) {
      await requestPinEmailCode();
      return;
    }
    if (!/^\d{6}$/.test(emailCode)) {
      toast.error("Enter the 6-digit code from your email.");
      return;
    }
    setPinLoading(true);
    try {
      const result = await callAuthPin<{ tokenHash: string }>({
        action: "verify-code",
        challengeId: pinChallengeId,
        code: emailCode,
      });
      const { error } = await supabase.auth.verifyOtp({ token_hash: result.tokenHash, type: "magiclink" });
      if (error) throw error;
      applyRememberMe();
      rememberSignInEmail(email);
      finishSignIn();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't verify the email code.");
    } finally {
      setPinLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      localStorage.setItem("zscribe_remember", rememberMe ? "1" : "0");
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: safeNext ? window.location.origin + safeNext : window.location.origin,
      });
      if (result.error) {
        toast.error("Google sign-in failed. Please try again.");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      navigate(safeNext ?? "/dashboard");
    } catch {
      toast.error("Google sign-in failed. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleOAuth = async (
    provider: "microsoft" | "lovable",
    setBusy: (v: boolean) => void,
  ) => {
    setBusy(true);
    try {
      localStorage.setItem("zscribe_remember", rememberMe ? "1" : "0");
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: safeNext ? window.location.origin + safeNext : window.location.origin,
      });
      if (result.error) {
        toast.error("Sign-in failed. Please try again.");
        setBusy(false);
        return;
      }
      if (result.redirected) return;
      navigate(safeNext ?? "/dashboard");
    } catch {
      toast.error("Sign-in failed. Please try again.");
      setBusy(false);
    }
  };

  const applyRememberMe = () => {
    localStorage.setItem("zscribe_remember", rememberMe ? "1" : "0");
  };

  const handleResend = async () => {
    if (!email) {
      toast.error("Enter your email first so we know where to send it.");
      return;
    }
    setResendLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      toast.success("Verification email sent. Check your inbox, spam, junk, promotions, or other folder.");
    } catch (err: any) {
      toast.error(friendlyError(err.message || ""));
    } finally {
      setResendLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      toast.error("Enter your email first so we know where to send the link.");
      return;
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Password reset link sent. Check your inbox or spam folder.");
    } catch (err: any) {
      toast.error(friendlyError(err.message || ""));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        applyRememberMe();
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        rememberSignInEmail(email);
        finishSignIn();
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, school_name: schoolName },
            emailRedirectTo: safeNext ? window.location.origin + safeNext : window.location.origin,
          },
        });
        if (error) throw error;
        setSignupSuccess(true);
      }
    } catch (err: any) {
      toast.error(friendlyError(err.message || ""));
    } finally {
      setLoading(false);
    }
  };

  if (signupSuccess) {
    return (
      <main className="auth-surface flex min-h-[100dvh] flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <Seo title="Verify your Z-Scribe account" description="Check your email to finish creating your Z-Scribe Study Hub account." path="/auth" />
        <AuthHeader onHome={() => navigate("/")} />
        <section className="relative z-10 flex flex-1 items-center justify-center py-8">
          <div className="auth-entry w-full max-w-md">
            <div className="rounded-3xl border border-border bg-card/90 p-6 shadow-sm backdrop-blur-sm md:p-8">
              <div className="mb-5 text-center">
                <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10">
                  <Mail className="h-7 w-7 text-accent" />
                </div>
                <h1 className="mb-2 text-xl font-heading font-bold text-foreground">
                  Check your email to verify your account
                </h1>
                <p className="text-sm text-muted-foreground">
                  We sent a verification link to{" "}
                  <span className="break-all font-semibold text-foreground">{email}</span>.
                  Open your email app and tap the confirmation link before signing in.
                </p>
              </div>

              <div className="mb-5 space-y-2 rounded-xl bg-secondary/50 p-4 text-xs text-muted-foreground">
                {[
                  "Open your email inbox.",
                  "Search for \"Z-Scribe\" or \"Supabase\".",
                  "Check Spam, Junk, Promotions, or Other if you don't see it.",
                  "Tap the verification link.",
                  "Return here and sign in.",
                ].map((s, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="font-bold text-primary">{i + 1}.</span>
                    <span>{s}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Button className="w-full" onClick={() => { setSignupSuccess(false); setIsLogin(true); }}>
                  I verified my email — Sign In
                </Button>
                <Button variant="outline" className="w-full" onClick={handleResend} disabled={resendLoading}>
                  {resendLoading ? "Sending..." : "Resend verification email"}
                </Button>
                <Button variant="ghost" className="w-full" onClick={() => { setSignupSuccess(false); setIsLogin(false); }}>
                  Change email address
                </Button>
              </div>

              <p className="mt-5 text-center text-[11px] text-muted-foreground">
                If you used the wrong email address, go back and sign up again with the correct email.
              </p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const unlockKind = canPasskey ? deviceUnlockKind() : "pin";
  const UnlockIcon = unlockKind === "face" ? ScanFace : unlockKind === "fingerprint" ? Fingerprint : KeyRound;

  if (quickMode) {
    return (
      <main className="auth-surface min-h-[100dvh] flex flex-col px-5 sm:px-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Seo title="Sign in to Z-Scribe Study Hub" description="Sign in to continue your LGCSE study journey on Z-Scribe Study Hub." path="/auth" />
        <AuthHeader onHome={() => navigate("/")} />
        <section className="relative z-10 flex flex-1 items-center justify-center py-10 sm:py-14">
          <div className="auth-entry w-full max-w-sm text-center">
            <div aria-hidden="true" className="auth-unlock-emblem relative mx-auto mb-8 flex h-28 w-28 items-center justify-center rounded-3xl border border-primary/20 bg-card">
              <UnlockIcon className="!h-14 !w-14 text-primary" strokeWidth={1.75} />
              <span className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-accent"><ShieldCheck className="h-5 w-5" strokeWidth={1.75} /></span>
            </div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Your next chapter</p>
            <h1 className="break-words text-3xl font-heading font-bold leading-tight text-foreground">{quickUser ? `Welcome back, ${quickUser.name}` : "Welcome back."}</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{quickUser ? <span className="break-all">{quickUser.email}</span> : "A little closer to your goals.\nPick up where you left off."}</p>

            <div className="mt-8 space-y-3">
              <Button size="lg" onClick={handlePasskey} disabled={passkeyLoading} aria-label="Unlock with Face ID, fingerprint or PIN" className="h-12 w-full gap-3 text-sm font-semibold">
                {passkeyLoading ? <Loader2 className="motion-safe:animate-spin" /> : <UnlockIcon strokeWidth={1.75} />}
                {passkeyLoading ? "Waiting for your device…" : "Unlock with a passkey"}
                {!passkeyLoading && <ArrowRight className="ml-auto" strokeWidth={1.75} />}
              </Button>
              <p aria-live="polite" className="min-h-5 text-xs text-muted-foreground">{passkeyLoading ? "Confirm in your device’s unlock window." : "Face ID, fingerprint or device PIN"}</p>
            </div>

            <div className="my-6 flex items-center gap-4" aria-hidden="true"><span className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">or</span><span className="h-px flex-1 bg-border" /></div>
            <Button variant="outline" className="h-12 w-full gap-3 bg-card" disabled={passkeyLoading} onClick={() => switchToEmail()}><Mail strokeWidth={1.75} /> Use email and password</Button>
            {quickUser ? <Button variant="link" className="mt-5 h-auto whitespace-normal text-xs text-muted-foreground" disabled={passkeyLoading} onClick={() => { forgetQuickUser(); clearLastSignInEmail(); setQuickUser(null); setQuickMode(false); setLoginMethod("password"); }}>Not you? Use another account</Button> : <p className="mt-6 text-sm text-muted-foreground">New here? <Button variant="link" disabled={passkeyLoading} className="h-auto px-1 py-0 font-semibold" onClick={() => { setIsLogin(false); setQuickMode(false); }}>Create an account</Button></p>}
          </div>
        </section>
        <footer className="relative z-10 flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} /> Your device keeps your unlock details private.</p>
          <p className="text-[10px] uppercase tracking-widest">BY RETHABILE PHIRI</p>
        </footer>
      </main>
    );
  }

  return (
    <main className="auth-surface flex min-h-[100dvh] flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
      <Seo
        title={isLogin ? "Sign in to Z-Scribe Study Hub" : "Create your Z-Scribe account"}
        description={isLogin ? "Sign in to continue your LGCSE study journey on Z-Scribe Study Hub." : "Create a free Z-Scribe account to start mastering LGCSE topics with exam-style practice."}
        path="/auth"
      />
      <AuthHeader onHome={() => navigate("/")} />
      <section className="relative z-10 flex flex-1 items-center justify-center py-8">
        <div className="auth-entry w-full max-w-md">
          <div className="mb-6 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
              {isLogin ? "Continue your studies" : "Join the study hub"}
            </p>
            <h1 className="text-3xl font-heading font-bold text-foreground">
              {isLogin ? "Welcome back." : "Create your account."}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {isLogin ? "Sign in and pick up where you left off." : "Build your LGCSE study routine with Z-Scribe."}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-card/90 p-5 shadow-sm backdrop-blur-sm md:p-6">

          {!isLogin && (
            <div className="text-xs text-muted-foreground bg-primary/5 border border-primary/15 rounded-lg p-3 mb-4">
              Create your free Z-Scribe account. <span className="font-semibold text-foreground">Use an email address you can open</span> — we may send a verification link.
            </div>
          )}

          {isLogin && canPasskey && (
            <Button
              type="button"
              className="mb-2 h-12 w-full gap-3"
              onClick={handlePasskey}
              disabled={passkeyLoading || loading}
            >
              {passkeyLoading ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" /> : <Fingerprint className="h-5 w-5" />}
              {passkeyLoading ? "Waiting for your device..." : "Sign in with a passkey"}
              {!passkeyLoading && <ArrowRight className="ml-auto h-4 w-4" strokeWidth={1.75} />}
            </Button>
          )}
          {isLogin && canPasskey && (
            <p aria-live="polite" className="mb-3 text-center text-xs text-muted-foreground">
              {passkeyLoading ? "Confirm in your device’s unlock window." : "Face ID, fingerprint or device PIN"}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="mb-2 h-11 w-full gap-2 bg-background/70"
            onClick={handleGoogle}
            disabled={googleLoading || loading}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fbbc04" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            {googleLoading ? "Opening Google..." : "Continue with Google"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="mb-2 h-11 w-full gap-2 bg-background/70"
            onClick={() => handleOAuth("microsoft", setMicrosoftLoading)}
            disabled={microsoftLoading || googleLoading || lovableLoading || loading}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 23 23"><rect x="1" y="1" width="10" height="10" fill="#f25022"/><rect x="12" y="1" width="10" height="10" fill="#7fba00"/><rect x="1" y="12" width="10" height="10" fill="#00a4ef"/><rect x="12" y="12" width="10" height="10" fill="#ffb900"/></svg>
            {microsoftLoading ? "Opening Microsoft..." : "Continue with Microsoft"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="mb-2 h-11 w-full gap-2 bg-background/70"
            onClick={() => handleOAuth("lovable", setLovableLoading)}
            disabled={lovableLoading || googleLoading || microsoftLoading || loading}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24" fill="none"><path d="M12 21s-7.5-4.9-9.8-9.2C.6 8.6 2.4 5 6 5c2.1 0 3.6 1.1 4.5 2.6L12 9l1.5-1.4C14.4 6.1 15.9 5 18 5c3.6 0 5.4 3.6 3.8 6.8C19.5 16.1 12 21 12 21z" fill="url(#lv)"/><defs><linearGradient id="lv" x1="2" y1="5" x2="22" y2="21"><stop stopColor="#ff6b6b"/><stop offset="1" stopColor="#a855f7"/></linearGradient></defs></svg>
            {lovableLoading ? "Opening Lovable..." : "Continue with Lovable"}
          </Button>
          <p className="text-[11px] text-muted-foreground text-center mb-4">
            Fastest option. Use the account you normally use on your phone.
          </p>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-wider">
              <span className="bg-card px-2 text-muted-foreground">or continue with email</span>
            </div>
          </div>

          {isLogin && (
            <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-secondary/60 p-1">
              <button
                type="button"
                onClick={() => { setLoginMethod("password"); setPinChallengeId(null); setPin(""); setEmailCode(""); }}
                aria-pressed={loginMethod === "password"}
                className={`min-h-10 rounded-lg px-2 text-xs font-semibold transition-colors ${loginMethod === "password" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => { setLoginMethod("pin"); setPinChallengeId(null); setPin(""); setEmailCode(""); }}
                aria-pressed={loginMethod === "pin"}
                className={`min-h-10 rounded-lg px-2 text-xs font-semibold transition-colors ${loginMethod === "pin" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                PIN + email code
              </button>
            </div>
          )}

          <form onSubmit={isLogin && loginMethod === "pin" ? handlePinSubmit : handleSubmit} className="space-y-3">
            {!isLogin && (
              <>
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input id="fullName" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Thabo Mokoena" required={!isLogin} />
                </div>
                <div>
                  <Label htmlFor="schoolName">School Name</Label>
                  <Input id="schoolName" type="text" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} placeholder="e.g. T'sakholo High School" required={!isLogin} />
                </div>
              </>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                required
                disabled={isLogin && loginMethod === "pin" && Boolean(pinChallengeId)}
              />
            </div>
            {isLogin && loginMethod === "pin" ? (
              pinChallengeId ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    If your email and PIN match, a 6-digit sign-in code was sent to your inbox.
                  </p>
                  <div>
                    <Label htmlFor="emailCode">Email verification code</Label>
                    <Input
                      id="emailCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      required
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <button type="button" onClick={() => { setPinChallengeId(null); setPin(""); setEmailCode(""); }} className="text-muted-foreground hover:text-foreground">
                      Change email or PIN
                    </button>
                    <button type="button" onClick={requestPinEmailCode} disabled={pinLoading} className="text-primary hover:underline disabled:opacity-50">
                      {pinLoading ? "Sending..." : "Resend code"}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <Label htmlFor="pin">4-digit Z-Scribe PIN</Label>
                  <Input
                    id="pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="••••"
                    maxLength={4}
                    pattern="[0-9]{4}"
                    required
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    We’ll send a one-time email code to confirm it’s you.
                  </p>
                </div>
              )
            ) : (
              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required={!isLogin || loginMethod === "password"}
                    minLength={6}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {isLogin && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    If you just created your account, verify your email first. Check inbox, spam or junk.
                  </p>
                )}
              </div>
            )}

            {isLogin && loginMethod === "password" && (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <button type="button" onClick={handleForgotPassword} className="text-xs text-primary hover:underline">
                  Forgot password?
                </button>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading || pinLoading}>
              {pinLoading
                ? pinChallengeId ? "Checking code..." : "Sending email code..."
                : loading ? "Please wait..."
                  : isLogin && loginMethod === "pin"
                    ? pinChallengeId ? "Verify and sign in" : "Send verification code"
                    : isLogin ? "Sign In" : "Create Account"}
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            {isLogin ? "New to Z-Scribe? " : "Already have an account? "}
            <button type="button" onClick={() => setIsLogin(!isLogin)} className="font-semibold text-primary hover:underline">
              {isLogin ? "Create an account" : "Sign in"}
            </button>
          </p>

          {isLogin && (
            <div className="mt-4 flex items-center justify-between text-xs">
              <button onClick={() => setHelpOpen(true)} className="inline-flex items-center gap-1 text-primary hover:underline">
                <HelpCircle className="h-3 w-3" /> Need help signing in?
              </button>
              <button onClick={handleResend} disabled={resendLoading} className="text-muted-foreground hover:text-foreground">
                {resendLoading ? "Sending..." : "Resend verification"}
              </button>
            </div>
          )}
          </div>
        </div>
      </section>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Sign-in help</DialogTitle>
          </DialogHeader>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" /> Make sure you verified your email.</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" /> Check Spam/Junk for the verification email.</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" /> Make sure your email is typed correctly.</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" /> Use the same password you created.</li>
            <li className="flex gap-2"><AlertCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" /> If you forgot your password, tap <span className="font-semibold text-foreground">Forgot password</span>.</li>
          </ul>
          <div className="space-y-2 pt-2">
            <Button variant="outline" className="w-full" onClick={handleResend} disabled={resendLoading}>
              {resendLoading ? "Sending..." : "Resend verification email"}
            </Button>
            <Button variant="ghost" className="w-full" onClick={handleForgotPassword}>
              Send password reset link
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default Auth;
