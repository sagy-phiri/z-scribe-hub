import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { GraduationCap, BookOpen, Brain, CheckCircle2 } from "lucide-react";

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [loading, setLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back!");
        const pending = sessionStorage.getItem("pending_buddy_code");
        if (pending) { sessionStorage.removeItem("pending_buddy_code"); navigate(`/buddy/${pending}`); }
        else navigate("/dashboard");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, school_name: schoolName },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        setSignupSuccess(true);
      }
    } catch (err: any) {
      toast.error(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  if (signupSuccess) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div className="bg-card rounded-2xl border border-border shadow-sm p-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-accent/10 mb-4">
              <CheckCircle2 className="h-8 w-8 text-accent" />
            </div>
            <h2 className="text-2xl font-heading font-bold text-foreground mb-3">
              Check Your Email! 📬
            </h2>
            <p className="text-muted-foreground text-sm mb-4">
              We've sent a verification link to <span className="font-semibold text-foreground">{email}</span>
            </p>
            <div className="bg-secondary/50 rounded-xl p-4 text-left space-y-3 mb-6">
              <h3 className="font-heading font-semibold text-foreground text-sm">What is Z-scribe?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Z-scribe is your AI-powered LGCSE study companion. It generates summaries, practice questions with examiner-style marking, and tracks your progress across all 20 LGCSE subjects.
              </p>
              <h3 className="font-heading font-semibold text-foreground text-sm">What to do next:</h3>
              <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside">
                <li>Open the verification email and click the link</li>
                <li>Sign in with your email and password</li>
                <li>Choose the subjects you're studying</li>
                <li>Start reading summaries and practising questions!</li>
              </ol>
            </div>
            <Button variant="outline" onClick={() => { setSignupSuccess(false); setIsLogin(true); }}>
              Back to Sign In
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Hero section */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-primary/10 mb-3">
            <GraduationCap className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-heading font-bold text-foreground">
            Z-scribe <span className="text-primary">LGCSE</span>
          </h1>
          <p className="text-muted-foreground mt-2">Your AI-powered study companion</p>

          {/* Feature pills */}
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {[
              { icon: BookOpen, label: "AI Summaries" },
              { icon: Brain, label: "Practice Qs" },
              { icon: GraduationCap, label: "20 Subjects" },
            ].map((f) => (
              <span key={f.label} className="inline-flex items-center gap-1.5 text-xs font-medium bg-secondary text-secondary-foreground px-3 py-1.5 rounded-full">
                <f.icon className="h-3 w-3" /> {f.label}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
          <div className="flex gap-2 mb-6">
            <Button
              variant={isLogin ? "default" : "outline"}
              className="flex-1"
              onClick={() => setIsLogin(true)}
            >
              Sign In
            </Button>
            <Button
              variant={!isLogin ? "default" : "outline"}
              className="flex-1"
              onClick={() => setIsLogin(false)}
            >
              Sign Up
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <>
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Thabo Mokoena"
                    required={!isLogin}
                  />
                </div>
                <div>
                  <Label htmlFor="schoolName">School Name</Label>
                  <Input
                    id="schoolName"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="e.g. Machabeng College"
                    required={!isLogin}
                  />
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
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
            </Button>
          </form>
        </div>

        <p className="text-[10px] text-muted-foreground text-center mt-6">
          Built with ❤️ by <span className="font-semibold text-foreground">RETHABILE PHIRI</span>
        </p>
      </div>
    </div>
  );
};

export default Auth;
