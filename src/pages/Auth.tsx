import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Fingerprint, GraduationCap, Mail, AlertCircle, CheckCircle2, HelpCircle, Eye, EyeOff } from "lucide-react";
import Seo from "@/components/Seo";
import { signInWithPasskey, passkeysSupported, getQuickUser, forgetQuickUser } from "@/hooks/usePasskeys";

const friendlyError = (raw: string): string => {
  const m = raw.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "That email or password doesn't look right. Try again or reset your password.";
  if (m.includes("email not confirmed") || m.includes("not verified") || m.includes("not confirmed")) return "Please verify your email before signing in. Check your inbox, spam, or junk folder.";
  if (m.includes("already registered") || m.includes("user already") || m.includes("already exists")) return "An account with this email already exists. Try signing in instead.";
  if (m.includes("password should be") || m.includes("weak")) return "Your password is too short. Use at least 6 characters.";
  if (m.includes("rate") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  return "Something went wrong. Please try again.";
};

const Auth = () => {
  const [params] = useSearchParams();
  const initialMode = params.get("mode") === "signup" ? false : true;
  const [isLogin, setIsLogin] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);
  const [lovableLoading, setLovableLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const canPasskey = passkeysSupported();
  const [quickUser, setQuickUser] = useState(() => (canPasskey ? getQuickUser() : null));
  const [quickMode, setQuickMode] = useState(() => !!(canPasskey && getQuickUser()) && params.get("mode") !== "signup");

  const useEmailInstead = (msg?: string) => {
    if (msg) toast.error(msg);
    if (quickUser) setEmail(quickUser.email);
    setIsLogin(true);
    setQuickMode(false);
  };

  const handlePasskey = async () => {
    setPasskeyLoading(true);
    try {
      localStorage.setItem("zscribe_remember", "1");
      const ok = await signInWithPasskey();
      if (ok) { toast.success("Welcome back!"); navigate(safeNext ?? "/dashboard"); }
    } catch (e: any) {
      if (quickMode) useEmailInstead((e.message || "That didn't work.") + " Sign in with email instead.");
      else toast.error(e.message || "Passkey sign-in failed. Use email instead.");
    } finally {
      setPasskeyLoading(false);
    }
  };
  const navigate = useNavigate();
  const rawNext = params.get("next");
  const safeNext = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;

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
        toast.success("Welcome back!");
        if (canPasskey && !localStorage.getItem("zscribe_passkey_prompt_dismissed")) {
          localStorage.setItem("zscribe_passkey_prompt_dismissed", "1");
          toast("Sign in faster next time", {
            description: "Set up a passkey to use Face ID, fingerprint or your PIN.",
            action: { label: "Set up", onClick: () => navigate("/settings?open=passkeys") },
            duration: 10000,
          });
        }
        const pending = sessionStorage.getItem("pending_buddy_code");
        if (safeNext) navigate(safeNext);
        else if (pending) { sessionStorage.removeItem("pending_buddy_code"); navigate(`/buddy/${pending}`); }
        else navigate("/dashboard");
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
      <main className="min-h-screen bg-background flex items-center justify-center px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-6 md:p-8">
            <div className="text-center mb-5">
              <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-accent/10 mb-3">
                <Mail className="h-7 w-7 text-accent" />
              </div>
              <h2 className="text-xl font-heading font-bold text-foreground mb-2">
                Check your email to verify your account
              </h2>
              <p className="text-sm text-muted-foreground">
                We sent a verification link to{" "}
                <span className="font-semibold text-foreground break-all">{email}</span>.
                Open your email app and tap the confirmation link before signing in.
              </p>
            </div>

            <div className="bg-secondary/50 rounded-xl p-4 space-y-2 text-xs text-muted-foreground mb-5">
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

            <p className="text-[11px] text-muted-foreground text-center mt-5">
              If you used the wrong email address, go back and sign up again with the correct email.
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (quickMode && quickUser) {
    return (
      <main className="min-h-[100dvh] bg-background flex items-center justify-center px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Seo title="Sign in to Z-Scribe Study Hub" description="Sign in to continue your LGCSE study journey on Z-Scribe Study Hub." path="/auth" />
        <div className="w-full max-w-sm text-center">
          <h1 className="text-2xl font-heading font-bold text-foreground">Welcome back, {quickUser.name}</h1>
          <p className="text-sm text-muted-foreground mt-1 break-all">{quickUser.email}</p>

          <button
            onClick={handlePasskey}
            disabled={passkeyLoading}
            aria-label="Unlock with Face ID, fingerprint or PIN"
            className="mx-auto mt-10 flex h-32 w-32 items-center justify-center rounded-full bg-primary/10 border-2 border-primary/30 text-primary shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:opacity-70"
          >
            <Fingerprint className={`h-16 w-16 ${passkeyLoading ? "animate-pulse" : ""}`} strokeWidth={1.5} />
          </button>
          <p className="mt-4 text-sm font-semibold text-foreground">
            {passkeyLoading ? "Check your device…" : "Tap to unlock"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Face ID, fingerprint or your device PIN</p>

          <div className="mt-10 space-y-2">
            <Button variant="outline" className="w-full" onClick={() => useEmailInstead()}>
              Use email and password instead
            </Button>
            <button
              onClick={() => { forgetQuickUser(); setQuickUser(null); setQuickMode(false); }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Not you? Use another account
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Seo
        title={isLogin ? "Sign in to Z-Scribe Study Hub" : "Create your Z-Scribe account"}
        description={isLogin ? "Sign in to continue your LGCSE study journey on Z-Scribe Study Hub." : "Create a free Z-Scribe account to start mastering LGCSE topics with exam-style practice."}
        path="/auth"
      />
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-primary/10 mb-3">
            <GraduationCap className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-heading font-bold text-foreground">
            Z-Scribe <span className="text-primary">Study Hub</span>
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">LGCSE topic-by-topic mastery</p>
        </div>

        <div className="bg-card rounded-2xl border border-border shadow-sm p-5 md:p-6">
          <div className="flex gap-2 mb-5">
            <Button variant={isLogin ? "default" : "outline"} className="flex-1" onClick={() => setIsLogin(true)}>Sign In</Button>
            <Button variant={!isLogin ? "default" : "outline"} className="flex-1" onClick={() => setIsLogin(false)}>Sign Up</Button>
          </div>

          {!isLogin && (
            <div className="text-xs text-muted-foreground bg-primary/5 border border-primary/15 rounded-lg p-3 mb-4">
              Create your free Z-Scribe account. <span className="font-semibold text-foreground">Use an email address you can open</span> — we may send a verification link.
            </div>
          )}

          {isLogin && canPasskey && (
            <Button
              type="button"
              className="w-full mb-3 h-11 gap-2"
              onClick={handlePasskey}
              disabled={passkeyLoading || loading}
            >
              <Fingerprint className="h-5 w-5" />
              {passkeyLoading ? "Waiting for your device..." : "Sign in with a passkey"}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="w-full mb-2"
            onClick={handleGoogle}
            disabled={googleLoading || loading}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fbbc04" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            {googleLoading ? "Opening Google..." : "Continue with Google"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full mb-2"
            onClick={() => handleOAuth("microsoft", setMicrosoftLoading)}
            disabled={microsoftLoading || googleLoading || lovableLoading || loading}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 23 23"><rect x="1" y="1" width="10" height="10" fill="#f25022"/><rect x="12" y="1" width="10" height="10" fill="#7fba00"/><rect x="1" y="12" width="10" height="10" fill="#00a4ef"/><rect x="12" y="12" width="10" height="10" fill="#ffb900"/></svg>
            {microsoftLoading ? "Opening Microsoft..." : "Continue with Microsoft"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full mb-2"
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
              <span className="bg-card px-2 text-muted-foreground">or use email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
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
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student@example.com" required />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground rounded-md"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {isLogin && (
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  If you just created your account, verify your email first. Check inbox, spam or junk.
                </p>
              )}
            </div>

            {isLogin && (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <Checkbox checked={rememberMe} onCheckedChange={(v) => setRememberMe(v === true)} />
                  Remember me on this device
                </label>
                <button type="button" onClick={handleForgotPassword} className="text-xs text-primary hover:underline">
                  Forgot password?
                </button>
              </div>
            )}
            {isLogin && (
              <p className="text-[10px] text-muted-foreground -mt-1">Only tick this on your own phone.</p>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
            </Button>
          </form>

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
