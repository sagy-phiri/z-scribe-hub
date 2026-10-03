import Seo from "@/components/Seo";
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import ZScribeLogo from "@/components/ZScribeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import PasskeyManager from "@/components/PasskeyManager";
import BottomNav from "@/components/BottomNav";
import { subjects } from "@/data/subjects";
import { toast } from "sonner";
import {
  ShieldCheck, Building2, GraduationCap, User, BookMarked, CircleCheck, Target,
  Lock, HelpCircle, Fingerprint, LogOut, ChevronDown, CheckCircle2, Brain, Mail,
} from "lucide-react";

type Section = "personal" | "school" | "subjects" | "goal" | "style" | "passkeys" | "security" | "help";

const LEARNING_STYLES = [
  { key: "visual", label: "Visual", desc: "Diagrams & pictures" },
  { key: "auditory", label: "Auditory", desc: "Listening & speaking" },
  { key: "reading", label: "Reading", desc: "Notes & text" },
];

const inputCls =
  "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

const Settings = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { profile, refetch } = useProfile();

  const [params] = useSearchParams();
  const [open, setOpen] = useState<Section | null>((params.get("open") as Section) || null);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [school, setSchool] = useState("");
  const [why, setWhy] = useState("");
  const [style, setStyle] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || "");
    setSchool((profile as any).school_name || "");
    setWhy((profile as any).why_statement || "");
    setStyle((profile as any).learning_style || "");
    setSelectedSubjects(profile.selected_subjects || []);
  }, [profile]);

  const save = async (patch: Record<string, any>, msg: string) => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update(patch as any).eq("id", user.id);
    setSaving(false);
    if (error) return toast.error("Couldn't save — please try again.");
    await refetch();
    toast.success(msg);
    setOpen(null);
  };

  const toggleSubject = (key: string) =>
    setSelectedSubjects((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const sendPasswordReset = async () => {
    if (!user?.email) return;
    setSaving(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSaving(false);
    if (error) return toast.error("Couldn't send the email — try again shortly.");
    toast.success(`Password reset link sent to ${user.email}`);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const firstName = profile?.full_name?.split(" ")[0] || "Student";
  const initials = firstName[0]?.toUpperCase() || "Z";
  const subjectCount = profile?.selected_subjects?.length || 0;

  const SaveBtn = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
    <button
      onClick={onClick}
      disabled={saving || disabled}
      className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60"
    >
      {saving ? "Saving..." : "Save"}
    </button>
  );

  const panels: Record<Section, { icon: any; label: string; desc: string; body: JSX.Element }> = {
    personal: {
      icon: User, label: "Personal details", desc: profile?.full_name || "Add your name",
      body: (
        <div className="space-y-3">
          <label className="text-[11px] font-medium text-muted-foreground">Full name</label>
          <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} />
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Mail className="h-3 w-3" /> {user?.email}</p>
          <SaveBtn disabled={!fullName.trim()} onClick={() => save({ full_name: fullName.trim() }, "Name updated")} />
        </div>
      ),
    },
    school: {
      icon: Building2, label: "School", desc: (profile as any)?.school_name || "Add your school",
      body: (
        <div className="space-y-3">
          <input className={inputCls} placeholder="e.g. Maseru High School" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} />
          <SaveBtn onClick={() => save({ school_name: school.trim() || null }, "School updated")} />
        </div>
      ),
    },
    subjects: {
      icon: BookMarked, label: "Subjects", desc: `${subjectCount} subject${subjectCount === 1 ? "" : "s"} selected`,
      body: (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(subjects).map(([key, s]) => {
              const active = selectedSubjects.includes(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleSubject(key)}
                  className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
                    active ? "border-primary bg-primary/5" : "border-border bg-background"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base">{s.icon}</span>
                    <span className="text-[12px] font-semibold text-foreground truncate">{s.name}</span>
                  </span>
                  {active ? <CheckCircle2 className="h-4 w-4 text-primary shrink-0" /> : <CircleCheck className="h-4 w-4 text-muted-foreground/40 shrink-0" />}
                </button>
              );
            })}
          </div>
          <SaveBtn
            disabled={selectedSubjects.length === 0}
            onClick={() => save({ selected_subjects: selectedSubjects }, "Subjects updated")}
          />
        </div>
      ),
    },
    goal: {
      icon: Target, label: "My Why", desc: (profile as any)?.why_statement || "Why are you studying?",
      body: (
        <div className="space-y-3">
          <textarea className={`${inputCls} min-h-[90px] resize-y`} placeholder="e.g. I want to become a doctor and make my family proud." value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} />
          <SaveBtn onClick={() => save({ why_statement: why.trim() || null }, "Your Why is saved")} />
        </div>
      ),
    },
    style: {
      icon: Brain, label: "Learning style", desc: LEARNING_STYLES.find((l) => l.key === (profile as any)?.learning_style)?.label || "Choose how you learn best",
      body: (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {LEARNING_STYLES.map((l) => (
              <button
                key={l.key}
                onClick={() => setStyle(l.key)}
                className={`rounded-xl border-2 px-2 py-3 text-center transition-all ${style === l.key ? "border-primary bg-primary/5" : "border-border bg-background"}`}
              >
                <p className="text-[12px] font-semibold text-foreground">{l.label}</p>
                <p className="text-[10px] text-muted-foreground">{l.desc}</p>
              </button>
            ))}
          </div>
          <SaveBtn disabled={!style} onClick={() => save({ learning_style: style }, "Learning style updated")} />
        </div>
      ),
    },
    passkeys: {
      icon: Fingerprint, label: "Passkeys", desc: "Sign in with Face ID, fingerprint or PIN",
      body: <PasskeyManager />,
    },
    security: {
      icon: Lock, label: "Password & security", desc: "Change your password",
      body: (
        <div className="space-y-3">
          <p className="text-[12px] text-muted-foreground">We'll email you a secure link to set a new password.</p>
          <button onClick={sendPasswordReset} disabled={saving} className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60">
            {saving ? "Sending..." : "Send reset link"}
          </button>
        </div>
      ),
    },
    help: {
      icon: HelpCircle, label: "Help & support", desc: "Get help from the Z-Scribe team",
      body: (
        <div className="space-y-2 text-[12px] text-muted-foreground">
          <p>Stuck on a question? Ask the AI Chat tutor any time.</p>
          <button onClick={() => navigate("/chat")} className="w-full py-2.5 rounded-xl bg-secondary text-foreground font-semibold text-sm">Open AI Chat</button>
        </div>
      ),
    },
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <Seo title="Your Student Passport & Settings | Z-Scribe" description="Manage your Z-Scribe profile, LGCSE subjects, learning style and personal study goals." path="/settings" />
      <div className="w-full max-w-xl md:max-w-3xl mx-auto px-4 sm:px-6 pt-4 md:pt-8 space-y-5">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZScribeLogo size={36} />
            <div className="leading-tight">
              <h1 className="text-[15px] font-heading font-bold text-foreground">Settings</h1>
              <p className="text-[11px] text-primary flex items-center gap-1 font-medium">
                <ShieldCheck className="h-3 w-3" strokeWidth={2} /> Student Passport
              </p>
            </div>
          </div>
          <ThemeToggle />
        </header>

        <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-primary via-primary to-accent p-5 text-primary-foreground shadow-lg">
          <ShieldCheck className="absolute -right-4 -top-4 h-32 w-32 text-primary-foreground/10" strokeWidth={1} />
          <div className="flex items-center gap-4 relative">
            <div className="h-20 w-20 shrink-0 rounded-full overflow-hidden border-4 border-primary-foreground/30 bg-primary-foreground/20 flex items-center justify-center">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl font-heading font-bold">{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-heading font-bold truncate">{profile?.full_name || "Student"}</h2>
              <p className="text-[11px] flex items-center gap-1.5 opacity-90 mt-1">
                <Building2 className="h-3 w-3" /> {(profile as any)?.school_name || "Add your school"}
              </p>
              <p className="text-[11px] flex items-center gap-1.5 opacity-90">
                <GraduationCap className="h-3 w-3" /> LGCSE · {subjectCount} subject{subjectCount === 1 ? "" : "s"}
              </p>
              {(profile as any)?.why_statement && (
                <p className="text-[11px] italic opacity-90 mt-1 line-clamp-2">"{(profile as any).why_statement}"</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {(Object.keys(panels) as Section[]).map((key) => {
            const p = panels[key];
            const isOpen = open === key;
            return (
              <div key={key}>
                <button
                  onClick={() => setOpen(isOpen ? null : key)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center gap-3 p-4 text-left hover:bg-secondary/40 transition-colors"
                >
                  <div className="h-10 w-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
                    <p.icon className="h-[18px] w-[18px] text-foreground" strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-foreground">{p.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{p.desc}</p>
                  </div>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4">{p.body}</div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
          <button onClick={handleSignOut} className="w-full flex items-center gap-3 p-4 text-left hover:bg-destructive/5 transition-colors">
            <div className="h-10 w-10 rounded-xl bg-destructive/10 flex items-center justify-center shrink-0">
              <LogOut className="h-[18px] w-[18px] text-destructive" strokeWidth={1.75} />
            </div>
            <p className="text-[13px] font-semibold text-destructive">Sign out</p>
          </button>
        </section>
      </div>

      <BottomNav />
    </div>
  );
};

export default Settings;
