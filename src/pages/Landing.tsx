import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import AnimatedBackground from "@/components/AnimatedBackground";
import {
  MessageSquare,
  BookOpen,
  Camera,
  BookMarked,
  FileText,
  Calendar,
  BarChart3,
  Sparkles,
  Heart,
  Flame,
  GraduationCap,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { subjects } from "@/data/subjects";
import { syllabi } from "@/data/syllabi";

const features = [
  { icon: MessageSquare, title: "AI Chat tutor", desc: "Ask anything, get clear answers tuned to LGCSE." },
  { icon: Sparkles, title: "Smart summaries", desc: "Topic notes with diagrams that actually make sense." },
  { icon: CheckCircle2, title: "Practice questions", desc: "Exam-style questions with instant feedback." },
  { icon: Camera, title: "Camera scanner", desc: "Snap a past paper, get it solved and explained." },
  { icon: BookMarked, title: "Full syllabi", desc: "Every LGCSE syllabus, searchable in one place." },
  { icon: FileText, title: "Examiner reports", desc: "See exactly where students lose marks." },
  { icon: Calendar, title: "Personal timetable", desc: "A study plan built around your life." },
  { icon: BarChart3, title: "Progress tracking", desc: "Watch yourself level up week by week." },
];

const pillars = [
  { icon: Heart, title: "Personal", desc: "We anchor every study session in your reason — your family, your future, your why." },
  { icon: Flame, title: "Addictive (the good kind)", desc: "Built with the same psychology as your favourite apps, pointed at your grades." },
  { icon: GraduationCap, title: "Built for LGCSE", desc: "Not a generic tutor. Every feature is shaped around the Lesotho syllabus." },
];

const Landing = () => {
  const navigate = useNavigate();
  const subjectCount = Object.keys(subjects).length;
  const syllabusCount = syllabi.length;

  return (
    <div className="min-h-screen bg-background relative overflow-x-hidden">
      <AnimatedBackground />

      <div className="relative z-10">
        {/* Top bar */}
        <header className="px-5 py-4 flex items-center justify-between max-w-6xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="text-lg font-heading font-bold bg-gradient-to-r from-primary to-glow-accent bg-clip-text text-transparent">
              Z-scribe
            </span>
            <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">LGCSE</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => navigate("/auth")}>
            Sign in
          </Button>
        </header>

        {/* Hero */}
        <section className="px-5 pt-8 pb-16 max-w-6xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-6">
              <Sparkles className="h-3 w-3" /> Built for LGCSE students in Lesotho
            </div>
            <h1 className="text-4xl md:text-6xl font-heading font-bold leading-tight mb-5">
              The LGCSE study hub built around{" "}
              <span className="bg-gradient-to-r from-primary to-glow-accent bg-clip-text text-transparent">
                your why.
              </span>
            </h1>
            <p className="text-base md:text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
              Z-scribe turns motivation into mastery. AI tutoring, smart summaries, past paper scans, and a study plan that fits the life you actually live.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center items-stretch sm:items-center max-w-md mx-auto">
              <Button size="lg" className="w-full sm:w-auto" onClick={() => navigate("/auth")}>
                Start studying free <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
              >
                See how it works
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8 mt-10 text-xs text-muted-foreground">
              <div><span className="text-foreground font-bold text-lg">{subjectCount}</span> subjects</div>
              <div className="h-4 w-px bg-border" />
              <div><span className="text-foreground font-bold text-lg">{syllabusCount}</span> syllabi</div>
              <div className="h-4 w-px bg-border" />
              <div><span className="text-foreground font-bold text-lg">24/7</span> AI tutor</div>
            </div>
          </motion.div>
        </section>

        {/* Vision */}
        <section className="px-5 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">Why Z-scribe exists</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Every student has a reason they want to win — parents, money, freedom, proving someone wrong. We built a learning environment that presses on that reason and turns it into daily discipline.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {pillars.map((p, i) => (
              <motion.div
                key={p.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="p-6 h-full bg-card/60 backdrop-blur border-border/50">
                  <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                    <p.icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-heading font-bold text-lg mb-2">{p.title}</h3>
                  <p className="text-sm text-muted-foreground">{p.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="px-5 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">Everything you need in one app</h2>
            <p className="text-muted-foreground">No more juggling 6 tabs and a textbook.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
              >
                <Card className="p-5 h-full bg-card/60 backdrop-blur border-border/50 hover:border-primary/40 transition-colors">
                  <f.icon className="h-6 w-6 text-primary mb-3" />
                  <h3 className="font-semibold mb-1">{f.title}</h3>
                  <p className="text-xs text-muted-foreground">{f.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="px-5 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">How it works</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { step: "01", title: "Sign up free", desc: "30 seconds. Email or Google." },
              { step: "02", title: "Pick your subjects & your why", desc: "Tell us what you're studying and what you're studying for." },
              { step: "03", title: "Study with AI on your side", desc: "Summaries, questions, past papers, plan — all personalised." },
            ].map((s, i) => (
              <motion.div
                key={s.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="p-6 h-full bg-card/60 backdrop-blur border-border/50">
                  <div className="text-3xl font-heading font-bold text-primary/40 mb-2">{s.step}</div>
                  <h3 className="font-heading font-bold text-lg mb-2">{s.title}</h3>
                  <p className="text-sm text-muted-foreground">{s.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Credibility */}
        <section className="px-5 py-12 max-w-3xl mx-auto text-center">
          <Card className="p-8 bg-gradient-to-br from-primary/10 to-transparent border-primary/20">
            <p className="text-lg md:text-xl font-heading italic mb-3">
              "Built by a Mosotho student, for Basotho students."
            </p>
            <p className="text-xs text-muted-foreground tracking-widest">
              BY <span className="font-semibold text-foreground">RETHABILE PHIRI</span>
            </p>
          </Card>
        </section>

        {/* Final CTA */}
        <section className="px-5 py-16 max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
          >
            <h2 className="text-3xl md:text-5xl font-heading font-bold mb-4">
              Your LGCSE starts now.
            </h2>
            <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
              Join Z-scribe free today. No credit card. Just you, your books, and a tutor that never sleeps.
            </p>
            <Button size="lg" className="px-10" onClick={() => navigate("/auth")}>
              Join Z-scribe free <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border/50 px-5 py-6 text-center">
          <p className="text-[10px] text-muted-foreground tracking-widest">
            BY <span className="font-semibold text-foreground">RETHABILE PHIRI</span> • Z-scribe LGCSE Study Hub
          </p>
        </footer>
      </div>
    </div>
  );
};

export default Landing;
