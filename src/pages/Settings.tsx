import { useState, useEffect } from "react";
import LivingLayout from "@/components/LivingLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LearningStyleSelector, { type LearningStyle } from "@/components/LearningStyleSelector";
import { Button } from "@/components/ui/button";
import { Settings as SettingsIcon, Save, Palette, Check, BookOpen, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useColorTheme } from "@/hooks/useColorTheme";
import { subjects } from "@/data/subjects";

const Settings = () => {
  const { user } = useAuth();
  const { profile, refetch } = useProfile();
  const [style, setStyle] = useState<LearningStyle>("mixed");
  const [saving, setSaving] = useState(false);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [savingSubjects, setSavingSubjects] = useState(false);
  const { theme: colorTheme, themes: colorThemes, setTheme: setColorTheme } = useColorTheme();

  useEffect(() => {
    if (profile?.learning_style) setStyle(profile.learning_style as LearningStyle);
    if (profile?.selected_subjects) setSelectedSubjects(profile.selected_subjects);
  }, [profile]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ learning_style: style } as any)
        .eq("id", user.id);
      if (error) throw error;
      await refetch();
      toast.success("Learning style updated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const toggleSubject = (key: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSaveSubjects = async () => {
    if (!user) return;
    if (selectedSubjects.length === 0) {
      toast.error("Pick at least one subject");
      return;
    }
    setSavingSubjects(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ selected_subjects: selectedSubjects } as any)
        .eq("id", user.id);
      if (error) throw error;
      await refetch();
      toast.success("Your subjects are updated. Removed subjects keep their progress in case you add them back.");
    } catch (err: any) {
      toast.error(err.message || "Failed to save subjects");
    } finally {
      setSavingSubjects(false);
    }
  };

  const subjectsDirty =
    JSON.stringify([...selectedSubjects].sort()) !==
    JSON.stringify([...(profile?.selected_subjects || [])].sort());

  return (
    <LivingLayout>
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 rounded-xl p-2.5">
            <SettingsIcon className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h2 className="text-2xl font-heading font-bold text-foreground">Settings</h2>
            <p className="text-sm text-muted-foreground">Personalize your learning experience</p>
          </div>
        </div>

        {/* My Subjects */}
        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h3 className="font-heading font-bold text-foreground">My Subjects</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Add or remove the LGCSE subjects you're studying. Your progress is kept even if you remove a subject — it'll be there if you add it back later.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Object.entries(subjects).map(([key, s]) => {
              const active = selectedSubjects.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleSubject(key)}
                  className={`relative rounded-xl border-2 p-3 text-center transition-all ${
                    active
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border bg-background hover:border-primary/30"
                  }`}
                >
                  {active && <CheckCircle2 className="absolute top-1.5 right-1.5 h-4 w-4 text-primary" />}
                  <span className="text-2xl block mb-1">{s.icon}</span>
                  <span className="text-xs font-heading font-semibold text-card-foreground block leading-tight">
                    {s.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {selectedSubjects.length} selected
            </p>
            <Button
              onClick={handleSaveSubjects}
              disabled={savingSubjects || !subjectsDirty || selectedSubjects.length === 0}
              size="sm"
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {savingSubjects ? "Saving..." : "Save subjects"}
            </Button>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            <h3 className="font-heading font-bold text-foreground">Color Theme</h3>
          </div>
          <p className="text-sm text-muted-foreground">Pick a vibe. Changes apply instantly across the app.</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {colorThemes.map((t) => {
              const active = t.id === colorTheme.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setColorTheme(t.id)}
                  className={`relative rounded-xl p-3 border-2 transition-all hover:scale-105 ${
                    active ? "border-primary shadow-lg" : "border-border hover:border-primary/40"
                  }`}
                  style={{
                    background: `linear-gradient(135deg, hsl(${t.primary}), hsl(${t.accent}))`,
                  }}
                >
                  <div className="h-10" />
                  <div className="text-[11px] font-semibold text-white drop-shadow mt-1 text-center leading-tight">
                    {t.name}
                  </div>
                  {active && (
                    <div className="absolute top-1.5 right-1.5 bg-white/90 rounded-full p-0.5">
                      <Check className="h-3 w-3 text-primary" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <h3 className="font-heading font-bold text-foreground">Learning Style</h3>
          <p className="text-sm text-muted-foreground">How do you prefer to learn? This affects how content is presented to you.</p>
          <LearningStyleSelector value={style} onChange={setStyle} />
          <Button onClick={handleSave} disabled={saving} className="gap-2 w-full">
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      </div>
    </LivingLayout>
  );
};

export default Settings;
