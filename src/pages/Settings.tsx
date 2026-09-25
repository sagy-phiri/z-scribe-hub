import Seo from "@/components/Seo";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import ZScribeLogo from "@/components/ZScribeLogo";
import BottomNav from "@/components/BottomNav";
import { subjects } from "@/data/subjects";
import { toast } from "sonner";
import {
  Settings as SettingsIcon,
  ShieldCheck,
  Pencil,
  Building2,
  MapPin,
  GraduationCap,
  User,
  BookMarked,
  CircleCheck,
  Target,
  Lock,
  Bell,
  HelpCircle,
  LogOut,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

type Row = {
  icon: any;
  label: string;
  desc: string;
  onClick: () => void;
  danger?: boolean;
};

const Settings = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { profile, refetch } = useProfile();

  const [editing, setEditing] = useState<null | "subjects">(null);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile?.selected_subjects) setSelectedSubjects(profile.selected_subjects);
  }, [profile]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const toggleSubject = (key: string) =>
    setSelectedSubjects((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const saveSubjects = async () => {
    if (!user || selectedSubjects.length === 0) {
      toast.error("Pick at least one subject");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ selected_subjects: selectedSubjects } as any)
      .eq("id", user.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    await refetch();
    toast.success("Subjects updated");
    setEditing(null);
  };

  const firstName = profile?.full_name?.split(" ")[0] || "Student";
  const initials = firstName[0]?.toUpperCase() || "Z";

  const rows: Row[] = [
    {
      icon: User,
      label: "Personal details",
      desc: "View and edit your personal information",
      onClick: () => toast("Personal details editor coming soon"),
    },
    {
      icon: Building2,
      label: "School details",
      desc: "View and edit your school information",
      onClick: () => toast("School details editor coming soon"),
    },
    {
      icon: BookMarked,
      label: "Subjects",
      desc: "Manage your subjects",
      onClick: () => setEditing("subjects"),
    },
    {
      icon: Target,
      label: "Learning goal",
      desc: "Your target and motivation",
      onClick: () => navigate("/onboarding"),
    },
    {
      icon: Lock,
      label: "Account & security",
      desc: "Password and security settings",
      onClick: () => navigate("/reset-password"),
    },
    {
      icon: Bell,
      label: "Notifications",
      desc: "Manage your preferences",
      onClick: () => toast("Notification preferences coming soon"),
    },
    {
      icon: HelpCircle,
      label: "Help & support",
      desc: "Get help and contact us",
      onClick: () => toast("Help center coming soon"),
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-20">
      <Seo title="Your Student Passport & Settings | Z-Scribe" description="Manage your Z-Scribe profile, LGCSE subjects, learning style and personal study goals." path="/settings" />
      <div className="w-full max-w-xl md:max-w-3xl mx-auto px-4 sm:px-6 pt-4 md:pt-8 space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ZScribeLogo size={36} />
            <div className="leading-tight">
              <p className="text-[15px] font-heading font-bold text-foreground">Z-Scribe-Study-Hub</p>
              <p className="text-[11px] text-primary flex items-center gap-1 font-medium">
                <ShieldCheck className="h-3 w-3" strokeWidth={2} /> Student Passport
              </p>
            </div>
          </div>
          <button
            onClick={() => toast("Settings panel")}
            className="h-10 w-10 rounded-full bg-secondary/70 flex items-center justify-center hover:bg-secondary transition-colors"
            aria-label="Settings"
          >
            <SettingsIcon className="h-[18px] w-[18px] text-foreground" strokeWidth={1.75} />
          </button>
        </header>

        {/* Passport card */}
        <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-primary via-primary to-accent p-5 text-primary-foreground shadow-lg">
          <ShieldCheck
            className="absolute -right-4 -top-4 h-32 w-32 text-primary-foreground/10"
            strokeWidth={1}
          />
          <div className="flex items-center gap-4 relative">
            <div className="relative shrink-0">
              <div className="h-20 w-20 rounded-full overflow-hidden border-4 border-primary-foreground/30 bg-primary-foreground/20 flex items-center justify-center">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-2xl font-heading font-bold">{initials}</span>
                )}
              </div>
              <button
                className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-primary-foreground text-primary flex items-center justify-center shadow"
                aria-label="Change photo"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xl font-heading font-bold truncate">{firstName}</h2>
                <Pencil className="h-3.5 w-3.5 opacity-70" strokeWidth={2} />
              </div>
              <p className="text-[12px] opacity-90 truncate">{profile?.full_name || "Add your full name"}</p>
              <div className="mt-1.5 space-y-0.5">
                <p className="text-[11px] flex items-center gap-1.5 opacity-90">
                  <Building2 className="h-3 w-3" strokeWidth={1.75} />
                  {profile?.school_name || "Add your school"}
                </p>
                <p className="text-[11px] flex items-center gap-1.5 opacity-90">
                  <MapPin className="h-3 w-3" strokeWidth={1.75} />
                  Maseru, Lesotho
                </p>
                <p className="text-[11px] flex items-center gap-1.5 opacity-90">
                  <GraduationCap className="h-3 w-3" strokeWidth={1.75} />
                  Form 5 / LGCSE
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Rows */}
        <section className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {rows.map((r) => (
            <button
              key={r.label}
              onClick={r.onClick}
              className="w-full flex items-center gap-3 p-4 text-left hover:bg-secondary/40 transition-colors"
            >
              <div className="h-10 w-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
                <r.icon className="h-[18px] w-[18px] text-foreground" strokeWidth={1.75} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-foreground">{r.label}</p>
                <p className="text-[11px] text-muted-foreground truncate">{r.desc}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>
          ))}
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 p-4 text-left hover:bg-red-500/5 transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
              <LogOut className="h-[18px] w-[18px] text-red-500" strokeWidth={1.75} />
            </div>
            <p className="text-[13px] font-semibold text-red-500">Sign out</p>
          </button>
        </section>

        {/* Inline subject editor */}
        {editing === "subjects" && (
          <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-foreground text-sm">Edit subjects</h3>
              <button onClick={() => setEditing(null)} className="text-[12px] text-muted-foreground">
                Cancel
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">Select all subjects you are studying.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(subjects).map(([key, s]) => {
                const active = selectedSubjects.includes(key);
                return (
                  <button
                    key={key}
                    onClick={() => toggleSubject(key)}
                    className={`flex items-center justify-between rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
                      active ? "border-primary bg-primary/5" : "border-border bg-background"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-base">{s.icon}</span>
                      <span className="text-[12px] font-semibold text-foreground">{s.name}</span>
                    </span>
                    {active ? (
                      <CheckCircle2 className="h-4 w-4 text-primary" strokeWidth={2} />
                    ) : (
                      <CircleCheck className="h-4 w-4 text-muted-foreground/40" strokeWidth={1.5} />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              onClick={saveSubjects}
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save subjects"}
            </button>
          </section>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default Settings;
