import Seo from "@/components/Seo";
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Capacitor } from "@capacitor/core";
import { NATIVE_PASSWORD_RESET_URL } from "@/native/authLinks";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { saveAccountProfile, type ProfilePatch } from "@/services/profilePersistence";
import { Button } from "@/components/ui/button";
import ZScribeLogo from "@/components/ZScribeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import PasskeyManager from "@/components/PasskeyManager";
import AuthMethodsManager from "@/components/AuthMethodsManager";
import BottomNav from "@/components/BottomNav";
import { subjects } from "@/data/subjects";
import { toast } from "sonner";
import {
  ShieldCheck, Building2, GraduationCap, User, BookMarked, CircleCheck, Target,
  Lock, HelpCircle, Fingerprint, LogOut, CheckCircle2, Brain, Mail, Check, ChevronRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Section = "personal" | "school" | "subjects" | "goal" | "style" | "passkeys" | "sign_in" | "security" | "help";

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
  const { profile, refetch, loading, error: profileError } = useProfile();

  const [params] = useSearchParams();
  const requestedSection = params.get("open") as Section | null;
  const allowedSections: Section[] = ["personal", "school", "subjects", "goal", "style", "passkeys", "sign_in", "security", "help"];
  const [open, setOpen] = useState<Section | null>(requestedSection && allowedSections.includes(requestedSection) ? requestedSection : null);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [school, setSchool] = useState("");
  const [why, setWhy] = useState("");
  const [style, setStyle] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || "");
    setSchool(profile.school_name || "");
    setWhy(profile.why_statement || "");
    setStyle(profile.learning_style || "");
    setSelectedSubjects(profile.selected_subjects || []);
  }, [profile]);

  const save = async (patch: ProfilePatch, msg: string) => {
    if (!user) return;
    setSaving(true);
    try {
      await saveAccountProfile(user, patch);
      await refetch();
      toast.success(msg);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save your settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSubject = (key: string) =>
    setSelectedSubjects((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const sendPasswordReset = async () => {
    if (!user?.email) return;
    setSaving(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: Capacitor.getPlatform() === "android"
        ? NATIVE_PASSWORD_RESET_URL
        : `${window.location.origin}/reset-password`,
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
  const selectedMatchesSaved = selectedSubjects.length === subjectCount && selectedSubjects.every((key) => profile?.selected_subjects?.includes(key));
  const isDirty = open === "personal" ? fullName !== (profile?.full_name || "")
    : open === "school" ? school !== (profile?.school_name || "")
      : open === "subjects" ? !selectedMatchesSaved
        : open === "goal" ? why !== (profile?.why_statement || "")
          : open === "style" ? style !== (profile?.learning_style || "")
            : false;

  const discardChanges = () => {
    if (open === "personal") setFullName(profile?.full_name || "");
    if (open === "school") setSchool(profile?.school_name || "");
    if (open === "subjects") setSelectedSubjects(profile?.selected_subjects || []);
    if (open === "goal") setWhy(profile?.why_statement || "");
    if (open === "style") setStyle(profile?.learning_style || "");
  };

  const SaveBtn = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <p className={`text-[11px] ${isDirty ? "text-primary" : "text-muted-foreground"}`} aria-live="polite">
        {isDirty ? "Unsaved changes" : "Up to date"}
      </p>
      <div className="flex gap-2">
        <button onClick={discardChanges} disabled={saving || !isDirty} className="min-h-10 rounded-md px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40">
          Discard
        </button>
        <button
          onClick={onClick}
          disabled={saving || loading || disabled || !isDirty}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? "Saving..." : <><Check className="h-4 w-4" /> Save changes</>}
        </button>
      </div>
    </div>
  );

  const panels: Record<Section, { icon: LucideIcon; label: string; desc: string; detail: string; body: ReactNode }> = {
    personal: {
      icon: User, label: "Personal details", desc: profile?.full_name || "Add your name", detail: "Keep your account profile up to date.",
      body: (
        <div className="space-y-3">
          <label htmlFor="settings-full-name" className="block text-[11px] font-medium text-muted-foreground">Full name</label>
          <input id="settings-full-name" autoComplete="name" className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} />
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Mail className="h-3 w-3" /> {user?.email}</p>
          <SaveBtn disabled={!fullName.trim()} onClick={() => save({ full_name: fullName.trim() }, "Name updated")} />
        </div>
      ),
    },
    school: {
      icon: Building2, label: "School", desc: profile?.school_name || "Add your school", detail: "Used to personalize your study experience.",
      body: (
        <div className="space-y-3">
          <label htmlFor="settings-school" className="block text-[11px] font-medium text-muted-foreground">School name</label>
          <input id="settings-school" autoComplete="organization" className={inputCls} placeholder="e.g. Maseru High School" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} />
          <SaveBtn onClick={() => save({ school_name: school.trim() || null }, "School updated")} />
        </div>
      ),
    },
    subjects: {
      icon: BookMarked, label: "Subjects", desc: `${subjectCount} subject${subjectCount === 1 ? "" : "s"} selected`, detail: "Choose the subjects you are currently preparing for.",
      body: (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(subjects).map(([key, s]) => {
              const active = selectedSubjects.includes(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleSubject(key)}
                  aria-pressed={active}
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
          <p className="text-[11px] text-muted-foreground">{selectedSubjects.length} selected. Choose the subjects you want reflected across your study plan.</p>
          <SaveBtn
            disabled={selectedSubjects.length === 0}
            onClick={() => save({ selected_subjects: selectedSubjects }, "Subjects updated")}
          />
        </div>
      ),
    },
    goal: {
      icon: Target, label: "My Why", desc: profile?.why_statement || "Why are you studying?", detail: "A reminder of what you are working toward.",
      body: (
        <div className="space-y-3">
          <label htmlFor="settings-why" className="block text-[11px] font-medium text-muted-foreground">Your reason for studying</label>
          <textarea id="settings-why" className={`${inputCls} min-h-[90px] resize-y`} placeholder="What are you working toward?" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} />
          <p className="text-right text-[10px] text-muted-foreground">{why.length}/300</p>
          <SaveBtn onClick={() => save({ why_statement: why.trim() || null }, "Your Why is saved")} />
        </div>
      ),
    },
    style: {
      icon: Brain, label: "Learning style", desc: LEARNING_STYLES.find((l) => l.key === profile?.learning_style)?.label || "Choose how you learn best", detail: "Guide the way learning material is presented.",
      body: (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {LEARNING_STYLES.map((l) => (
              <button
                key={l.key}
                onClick={() => setStyle(l.key)}
                aria-pressed={style === l.key}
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
      icon: Fingerprint, label: "Passkeys", desc: "Sign in with your device", detail: "Manage biometric and device-based sign-in.",
      body: <PasskeyManager />,
    },
    sign_in: {
      icon: ShieldCheck, label: "Sign-in methods", desc: "Choose your preferred sign-in", detail: "Manage your PIN and the sign-in method preferred on this device.",
      body: <AuthMethodsManager />,
    },
    security: {
      icon: Lock, label: "Password & security", desc: "Change your password", detail: "Send a secure password reset link to your email.",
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
      icon: HelpCircle, label: "Help & support", desc: "Get help from the Z-Scribe team", detail: "Find a route back to learning support.",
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
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-4 sm:px-6 md:pt-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZScribeLogo size={36} />
            <div className="leading-tight">
              <h1 className="font-heading text-[15px] font-bold text-foreground">Settings</h1>
              <p className="flex items-center gap-1 text-[11px] font-medium text-primary"><ShieldCheck className="h-3 w-3" /> Student Passport</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">Appearance</span>
            <ThemeToggle />
          </div>
        </header>

        {profileError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border border-destructive/30 rounded-md p-3 text-sm text-destructive">
          <p>{profileError}</p>
          <Button variant="outline" disabled={loading} onClick={() => void refetch()}>Retry</Button>
        </div>}

        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-accent p-5 text-primary-foreground shadow-lg">
          <ShieldCheck className="absolute -right-4 -top-4 h-32 w-32 text-primary-foreground/10" strokeWidth={1} />
          <div className="relative flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary-foreground/30 bg-primary-foreground/20 font-heading text-xl font-bold">
              {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase opacity-80">Your study profile</p>
              <h2 className="mt-1 truncate font-heading text-xl font-bold">{profile?.full_name || "Student"}</h2>
              <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] opacity-90"><Mail className="h-3 w-3 shrink-0" />{user?.email}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] opacity-90">
                <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" />{profile?.school_name || "School not set"}</span>
                <span className="inline-flex items-center gap-1"><GraduationCap className="h-3 w-3" />{subjectCount} subject{subjectCount === 1 ? "" : "s"}</span>
              </p>
              {profile?.why_statement && <p className="mt-2 line-clamp-2 text-[11px] italic opacity-90">“{profile.why_statement}”</p>}
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between px-1">
          <div><h2 className="font-heading text-lg font-bold">Account & preferences</h2><p className="text-xs text-muted-foreground">Choose a section to view or update.</p></div>
          <span className="text-[10px] text-muted-foreground">{open === "subjects" ? `${subjectCount} selected` : "Changes save to your account"}</span>
        </div>

        <section className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
          {(Object.keys(panels) as Section[]).map((key) => {
            const panel = panels[key];
            const expanded = open === key;
            return (
              <div key={key}>
                <button onClick={() => setOpen(expanded ? null : key)} aria-expanded={expanded} className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-secondary/40">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${expanded ? "bg-primary/10 text-primary" : "bg-secondary text-foreground"}`}>
                    <panel.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-foreground">{panel.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{panel.desc}</p>
                  </div>
                  <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`} />
                </button>
                {expanded && (
                  <div className="space-y-3 px-4 pb-5 pl-[4.25rem]">
                    <p className="text-[11px] text-muted-foreground">{panel.detail}</p>
                    {panel.body}
                  </div>
                )}
              </div>
            );
          })}
          <button onClick={handleSignOut} className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-destructive/5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10"><LogOut className="h-[18px] w-[18px] text-destructive" strokeWidth={1.75} /></div>
            <div><p className="text-[13px] font-semibold text-destructive">Sign out</p><p className="text-[11px] text-muted-foreground">End this session on this device</p></div>
          </button>
        </section>
      </div>

      <BottomNav />
    </div>
  );
};

export default Settings;
