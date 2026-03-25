import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { CheckCircle2, GraduationCap, ArrowRight } from "lucide-react";
import { toast } from "sonner";

const Onboarding = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggle = (key: string) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async () => {
    if (selected.length === 0) {
      toast.error("Please select at least one subject");
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ selected_subjects: selected } as any)
        .eq("id", user.id);
      if (error) throw error;
      toast.success("Subjects saved! Let's start studying 🎉");
      navigate("/");
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary/10 mb-4">
            <GraduationCap className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-heading font-bold text-foreground">
            Welcome to Z-scribe! 🎓
          </h1>
          <p className="text-muted-foreground mt-2 max-w-md mx-auto">
            Select the LGCSE subjects you're studying. You can change these later in your profile.
          </p>
        </div>

        {/* Subject grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-8">
          {Object.entries(subjects).map(([key, subject]) => {
            const isSelected = selected.includes(key);
            return (
              <button
                key={key}
                onClick={() => toggle(key)}
                className={`relative rounded-xl border-2 p-4 text-center transition-all duration-200 ${
                  isSelected
                    ? "border-primary bg-primary/5 shadow-md scale-[1.02]"
                    : "border-border bg-card hover:border-primary/30 hover:shadow-sm"
                }`}
              >
                {isSelected && (
                  <CheckCircle2 className="absolute top-2 right-2 h-5 w-5 text-primary" />
                )}
                <span className="text-3xl block mb-2">{subject.icon}</span>
                <span className="text-sm font-heading font-semibold text-card-foreground leading-tight block">
                  {subject.name}
                </span>
                <span className="text-[10px] text-muted-foreground mt-1 block">
                  {subject.topics.length} topics
                </span>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            {selected.length} subject{selected.length !== 1 ? "s" : ""} selected
          </p>
          <Button
            onClick={handleSave}
            disabled={saving || selected.length === 0}
            size="lg"
            className="gap-2 px-8"
          >
            {saving ? "Saving..." : "Start Studying"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
