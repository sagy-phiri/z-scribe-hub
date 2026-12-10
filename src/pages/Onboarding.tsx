import Seo from "@/components/Seo";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { saveAccountProfile } from "@/services/profilePersistence";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, GraduationCap, ArrowRight, ArrowLeft, Heart } from "lucide-react";
import { toast } from "sonner";
import LearningStyleSelector, { type LearningStyle } from "@/components/LearningStyleSelector";
import ZScribeLogo from "@/components/ZScribeLogo";

const WHY_CATEGORIES = [
  { key: "family", emoji: "👨‍👩‍👧", label: "Make family proud", hint: "Parents, siblings, the people who believed in me" },
  { key: "future", emoji: "🚀", label: "Build my future", hint: "Career, university, financial freedom" },
  { key: "prove", emoji: "🔥", label: "Prove doubters wrong", hint: "Show the people who counted me out" },
  { key: "self", emoji: "💎", label: "Become my best self", hint: "Self-respect, discipline, growth" },
  { key: "home", emoji: "🏠", label: "Change things at home", hint: "Lift my family out of where we are" },
  { key: "freedom", emoji: "🌍", label: "Freedom & options", hint: "Travel, choose my own life" },
];

const VIBES = [
  { key: "gamer", emoji: "🎮", label: "Gamer" },
  { key: "tiktok", emoji: "📱", label: "TikTok / Social" },
  { key: "social", emoji: "💬", label: "Social Life" },
  { key: "music", emoji: "🎵", label: "Music" },
  { key: "sports", emoji: "⚽", label: "Sports" },
  { key: "dating", emoji: "❤️", label: "Dating / Glow up" },
  { key: "money", emoji: "💰", label: "Money / Hustle" },
  { key: "creator", emoji: "🎨", label: "Creator / Art" },
];

const Onboarding = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [learningStyle, setLearningStyle] = useState<LearningStyle>("mixed");
  const [whyCategory, setWhyCategory] = useState<string>("");
  const [whyStatement, setWhyStatement] = useState<string>("");
  const [vibes, setVibes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggle = (key: string) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };
  const toggleVibe = (key: string) => {
    setVibes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async () => {
    if (selected.length === 0) {
      toast.error("Please select at least one subject");
      return;
    }
    if (!whyCategory) {
      toast.error("Pick what drives you");
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      await saveAccountProfile(user, {
          selected_subjects: selected,
          learning_style: learningStyle,
          why_category: whyCategory,
          why_statement: whyStatement.trim().slice(0, 500),
          vibe_interests: vibes,
        });
      toast.success("Locked in. Let's go change your story 🔥");
      navigate("/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const headers = {
    1: { title: "Welcome to Z-scribe! 🎓", sub: "Select the LGCSE subjects you're studying. You can change these later." },
    2: { title: "How do you learn best? 🧠", sub: "Choose your preferred learning style. This personalizes how content is shown to you." },
    3: { title: "What's your why? 💫", sub: "Every top student has a reason. We'll remind you of yours when it gets hard." },
  } as const;

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Set Up Your Study Hub — Z-Scribe" description="Pick your LGCSE subjects and your personal why to start studying with Z-Scribe." path="/onboarding" />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="mb-6 flex justify-center">
          <ZScribeLogo size={56} linkTo={null} />
        </div>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary/10 mb-4">
            {step === 3 ? <Heart className="h-8 w-8 text-primary" /> : <GraduationCap className="h-8 w-8 text-primary" />}
          </div>
          <h1 className="text-3xl font-heading font-bold text-foreground">{headers[step].title}</h1>
          <p className="text-muted-foreground mt-2 max-w-md mx-auto">{headers[step].sub}</p>
          <div className="flex items-center justify-center gap-2 mt-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className={`h-2 w-8 rounded-full transition-colors ${step === n ? "bg-primary" : step > n ? "bg-primary/60" : "bg-primary/20"}`} />
            ))}
          </div>
        </div>

        {step === 1 && (
          <>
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
                    {isSelected && <CheckCircle2 className="absolute top-2 right-2 h-5 w-5 text-primary" />}
                    <span className="text-3xl block mb-2">{subject.icon}</span>
                    <span className="text-sm font-heading font-semibold text-card-foreground leading-tight block">{subject.name}</span>
                    <span className="text-[10px] text-muted-foreground mt-1 block">{subject.topics.length} topics</span>
                  </button>
                );
              })}
            </div>
            <div className="text-center space-y-3">
              <p className="text-sm text-muted-foreground">{selected.length} subject{selected.length !== 1 ? "s" : ""} selected</p>
              <Button onClick={() => { if (selected.length === 0) { toast.error("Please select at least one subject"); return; } setStep(2); }} disabled={selected.length === 0} size="lg" className="gap-2 px-8">
                Next <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="max-w-md mx-auto mb-8">
              <LearningStyleSelector value={learningStyle} onChange={setLearningStyle} />
            </div>
            <div className="text-center space-y-3">
              <div className="flex justify-center gap-3">
                <Button variant="outline" onClick={() => setStep(1)} className="gap-2"><ArrowLeft className="h-4 w-4" /> Back</Button>
                <Button onClick={() => setStep(3)} size="lg" className="gap-2 px-8">Next <ArrowRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="max-w-2xl mx-auto space-y-6 mb-8">
              <div>
                <h2 className="text-sm font-heading font-semibold text-foreground mb-3 uppercase tracking-wide">Pick what drives you most</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {WHY_CATEGORIES.map((w) => {
                    const active = whyCategory === w.key;
                    return (
                      <button
                        key={w.key}
                        onClick={() => setWhyCategory(w.key)}
                        className={`relative rounded-xl border-2 p-4 text-left transition-all duration-200 ${
                          active ? "border-primary bg-primary/5 shadow-md scale-[1.02]" : "border-border bg-card hover:border-primary/30"
                        }`}
                      >
                        {active && <CheckCircle2 className="absolute top-2 right-2 h-5 w-5 text-primary" />}
                        <span className="text-2xl block mb-1">{w.emoji}</span>
                        <span className="text-sm font-heading font-semibold text-card-foreground block leading-tight">{w.label}</span>
                        <span className="text-[11px] text-muted-foreground mt-1 block leading-snug">{w.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-heading font-semibold text-foreground mb-2 uppercase tracking-wide">In your own words <span className="text-muted-foreground font-normal normal-case">(optional but powerful)</span></h2>
                <Textarea
                  value={whyStatement}
                  onChange={(e) => setWhyStatement(e.target.value.slice(0, 500))}
                  placeholder="Who are you doing this for, and what changes when you succeed?"
                  rows={3}
                  maxLength={500}
                  className="resize-none"
                />
                <p className="text-[11px] text-muted-foreground mt-1 text-right">{whyStatement.length}/500</p>
              </div>

              <div>
                <h2 className="text-sm font-heading font-semibold text-foreground mb-3 uppercase tracking-wide">What's your vibe? <span className="text-muted-foreground font-normal normal-case">(pick any)</span></h2>
                <div className="flex flex-wrap gap-2">
                  {VIBES.map((v) => {
                    const active = vibes.includes(v.key);
                    return (
                      <button
                        key={v.key}
                        onClick={() => toggleVibe(v.key)}
                        className={`px-3 py-2 rounded-full border-2 text-sm font-medium transition-all ${
                          active ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:border-primary/30"
                        }`}
                      >
                        <span className="mr-1">{v.emoji}</span>{v.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground mt-2">We'll use this to flavor your study breaks and rewards.</p>
              </div>
            </div>

            <div className="text-center space-y-3">
              <div className="flex justify-center gap-3">
                <Button variant="outline" onClick={() => setStep(2)} className="gap-2"><ArrowLeft className="h-4 w-4" /> Back</Button>
                <Button onClick={handleSave} disabled={saving || !whyCategory} size="lg" className="gap-2 px-8">
                  {saving ? "Saving..." : "Start Studying"} <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Onboarding;
