import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Seo from "@/components/Seo";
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
  Target,
  Mail,
  Search,
  Inbox,
  MousePointerClick,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import { subjects } from "@/data/subjects";
import { syllabi } from "@/data/syllabi";

const features = [
  { icon: Sparkles, title: "Smart summaries", desc: "Short syllabus-aligned notes that focus on what matters most." },
  { icon: CheckCircle2, title: "Practice questions", desc: "Original exam-style questions arranged by subject, topic, and subtopic." },
  { icon: Target, title: "Instant feedback", desc: "See model answers, marking points, and common mistakes." },
  { icon: BarChart3, title: "Progress tracking", desc: "Know your strong topics, weak areas, and improvement over time." },
  { icon: MessageSquare, title: "AI help", desc: "Ask for hints and explanations when you are stuck." },
  { icon: Flame, title: "Study flow", desc: "Learn → Practice → Review → Improve." },
];

const method = [
  { n: "1", title: "Choose a topic", desc: "Pick the subtopic you want to master today." },
  { n: "2", title: "Learn the key points", desc: "Short syllabus-aligned notes — only what you need." },
  { n: "3", title: "Practise exam-style questions", desc: "Original Z-Scribe questions that mirror the LGCSE pattern." },
  { n: "4", title: "Review mistakes and repeat", desc: "Marking points, model answers, and common mistakes — every time." },
];

const signupSteps = [
  { icon: MousePointerClick, title: "Click \"Create Account\"", desc: "Enter your full name, school name, email and password. Tap Create Account." },
  { icon: Mail, title: "Open your email app", desc: "Go to Gmail, Outlook, Yahoo Mail, or whichever email app you used." },
  { icon: Inbox, title: "Check your inbox", desc: "Look for an email from Z-Scribe asking you to confirm your email." },
  { icon: Search, title: "Check Spam or Junk", desc: "If you don't see it, open Spam, Junk, Promotions or Other." },
  { icon: CheckCircle2, title: "Tap the confirmation link", desc: "Open the email and tap the confirm/verify link." },
  { icon: RotateCcw, title: "Return to Z-Scribe", desc: "Come back, tap Sign In, enter your email and password, and continue studying." },
];

const Landing = () => {
  const navigate = useNavigate();
  const subjectCount = Object.keys(subjects).length;
  const syllabusCount = syllabi.length;

  return (
    <div className="min-h-screen bg-background relative overflow-x-hidden pb-[env(safe-area-inset-bottom)]">
      <Seo
        title="Z-Scribe Study Hub — LGCSE topic-by-topic mastery"
        description="Master LGCSE topic by topic with syllabus-aligned notes, original exam-style practice and progress tracking. Built for Basotho students."
        path="/landing"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "HowTo",
            name: "How to create a Z-Scribe account",
            description: "Sign up for Z-Scribe Study Hub and verify your email to start studying LGCSE topics.",
            step: [
              { "@type": "HowToStep", position: 1, name: "Click Create Account", text: "Enter your full name, school name, email and password. Tap Create Account." },
              { "@type": "HowToStep", position: 2, name: "Open your email app", text: "Go to Gmail, Outlook, Yahoo Mail, or whichever email app you used." },
              { "@type": "HowToStep", position: 3, name: "Check your inbox", text: "Look for an email from Z-Scribe asking you to confirm your email." },
              { "@type": "HowToStep", position: 4, name: "Check Spam or Junk", text: "If you don't see it, open Spam, Junk, Promotions or Other." },
              { "@type": "HowToStep", position: 5, name: "Tap the confirmation link", text: "Open the email and tap the confirm or verify link." },
              { "@type": "HowToStep", position: 6, name: "Return to Z-Scribe", text: "Come back, tap Sign In, enter your email and password, and continue studying." },
            ],
          },
        ]}
      />
      <AnimatedBackground />

      <main className="relative z-10">
        <header className="px-5 py-4 flex items-center justify-between max-w-6xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="text-lg font-heading font-bold bg-gradient-to-r from-primary to-glow-accent bg-clip-text text-transparent">
              Z-Scribe Study Hub
            </span>
            <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">LGCSE</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => navigate("/auth")}>Sign in</Button>
        </header>

        {/* HERO */}
        <section className="px-5 pt-8 pb-16 max-w-6xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-6">
              <Sparkles className="h-3 w-3" /> Built for LGCSE students in Lesotho
            </div>
            <h1 className="text-4xl md:text-6xl font-heading font-bold leading-tight mb-5">
              Master LGCSE{" "}
              <span className="bg-gradient-to-r from-primary to-glow-accent bg-clip-text text-transparent">
                topic by topic.
              </span>
            </h1>
            <p className="text-base md:text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
              Z-Scribe turns the study method used by top achievers into a smart learning hub: learn the topic,
              practise exam-style questions, review mistakes, and improve every day.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center items-stretch sm:items-center max-w-md mx-auto">
              <Button size="lg" className="w-full sm:w-auto" onClick={() => navigate("/auth")}>
                Start studying free <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="w-full sm:w-auto"
                onClick={() => document.getElementById("method")?.scrollIntoView({ behavior: "smooth" })}>
                See how it works
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-6">Built by a Mosotho student, for Basotho students.</p>
            <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8 mt-8 text-xs text-muted-foreground">
              <div><span className="text-foreground font-bold text-lg">{subjectCount}</span> subjects</div>
              <div className="h-4 w-px bg-border" />
              <div><span className="text-foreground font-bold text-lg">{syllabusCount}</span> syllabi</div>
              <div className="h-4 w-px bg-border" />
              <div><span className="text-foreground font-bold text-lg">24/7</span> AI help</div>
            </div>
          </motion.div>
        </section>

        {/* FOUNDER STORY */}
        <section className="px-5 py-12 max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">Why Z-Scribe exists</h2>
          </div>
          <Card className="p-6 md:p-8 bg-card/60 backdrop-blur border-border/50">
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed mb-5">
              "I built Z-Scribe after discovering that top achievers do not just read notes — they practise
              questions topic by topic until the exam pattern becomes familiar. I tested this with friends:
              we'd pick one topic, find related questions, practise, correct our mistakes, and repeat until
              mastery. It worked — but it was slow and tiring to do manually. Z-Scribe was created to make
              that system easier for every LGCSE student."
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {["From research", "to practice", "to proof", "to Z-Scribe"].map((step, i) => (
                <span key={step} className="inline-flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-full bg-primary/10 text-primary font-medium">{step}</span>
                  {i < 3 && <ArrowRight className="h-3 w-3 text-muted-foreground" />}
                </span>
              ))}
            </div>
          </Card>
        </section>

        {/* METHOD */}
        <section id="method" className="px-5 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">The Z-Scribe method</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Instead of jumping between PDFs, notes, textbooks, and random questions, Z-Scribe guides
              you through one focused study flow.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {method.map((m, i) => (
              <motion.div key={m.n} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
                <Card className="p-6 h-full bg-card/60 backdrop-blur border-border/50">
                  <div className="text-3xl font-heading font-bold text-primary/40 mb-2">{m.n}</div>
                  <h3 className="font-heading font-bold mb-2">{m.title}</h3>
                  <p className="text-sm text-muted-foreground">{m.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* FEATURES */}
        <section className="px-5 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">Everything you need in one app</h2>
            <p className="text-muted-foreground">No more juggling 6 tabs and a textbook.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {features.map((f, i) => (
              <motion.div key={f.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }} transition={{ delay: i * 0.05 }}>
                <Card className="p-5 h-full bg-card/60 backdrop-blur border-border/50 hover:border-primary/40 transition-colors">
                  <f.icon className="h-6 w-6 text-primary mb-3" />
                  <h3 className="font-semibold mb-1">{f.title}</h3>
                  <p className="text-xs text-muted-foreground">{f.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* PILOT / TRUST */}
        <section className="px-5 py-12 max-w-4xl mx-auto">
          <Card className="p-6 md:p-8 bg-gradient-to-br from-primary/10 to-transparent border-primary/20">
            <h2 className="text-2xl md:text-3xl font-heading font-bold mb-3">Built from a real student problem</h2>
            <p className="text-muted-foreground leading-relaxed">
              Z-Scribe is starting with LGCSE learners because students need a faster way to revise, practise,
              and understand where they lose marks. The goal is simple: help students study with direction,
              not confusion.
            </p>
          </Card>
        </section>

        {/* SIGN-UP HELP */}
        <section className="px-5 py-12 max-w-5xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-4xl font-heading font-bold mb-3">Having trouble signing up?</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              After creating your account, Z-Scribe may send a verification email. You need to open that
              email and confirm your account before signing in.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
            {signupSteps.map((s, i) => (
              <Card key={s.title} className="p-5 bg-card/60 backdrop-blur border-border/50">
                <div className="flex items-center gap-3 mb-3">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <s.icon className="h-4 w-4" />
                  </div>
                  <span className="text-xs font-bold text-primary">STEP {i + 1}</span>
                </div>
                <h3 className="font-semibold mb-1 text-sm">{s.title}</h3>
                <p className="text-xs text-muted-foreground">{s.desc}</p>
              </Card>
            ))}
          </div>
          <Card className="p-4 bg-destructive/10 border-destructive/30 flex items-start gap-3 mb-6">
            <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
            <p className="text-sm">
              <span className="font-semibold">Use a real email address you can open.</span>{" "}
              If you type the wrong email, you will not receive the verification link.
            </p>
          </Card>
          <div className="text-center">
            <Button size="lg" onClick={() => navigate("/auth")}>Go to Sign Up <ArrowRight className="h-4 w-4" /></Button>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="px-5 py-16 max-w-4xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
            <h2 className="text-3xl md:text-5xl font-heading font-bold mb-4">Your LGCSE starts now.</h2>
            <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
              Start with one topic. Practise. Review. Improve. Repeat until you are ready.
            </p>
            <Button size="lg" className="px-10" onClick={() => navigate("/auth")}>
              Join Z-Scribe free <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/50 px-5 py-6 text-center">
        <p className="text-[10px] text-muted-foreground tracking-widest">
          BY <span className="font-semibold text-foreground">RETHABILE PHIRI</span> • Z-Scribe LGCSE Study Hub
        </p>
      </footer>
    </div>
  );
};

export default Landing;
