import { useState, useEffect } from "react";
import LivingLayout from "@/components/LivingLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LearningStyleSelector, { type LearningStyle } from "@/components/LearningStyleSelector";
import { Button } from "@/components/ui/button";
import { Settings as SettingsIcon, Save, Palette, Check } from "lucide-react";
import { toast } from "sonner";
import { useColorTheme } from "@/hooks/useColorTheme";

const Settings = () => {
  const { user } = useAuth();
  const { profile, refetch } = useProfile();
  const [style, setStyle] = useState<LearningStyle>("mixed");
  const [saving, setSaving] = useState(false);
  const { theme: colorTheme, themes: colorThemes, setTheme: setColorTheme } = useColorTheme();

  useEffect(() => {
    if (profile?.learning_style) setStyle(profile.learning_style as LearningStyle);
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
