import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { motion } from "framer-motion";
import { Helmet } from "react-helmet-async";
import Seo from "@/components/Seo";
import { Button } from "@/components/ui/button";
import AnimatedBackground from "@/components/AnimatedBackground";
import ZScribeLogo from "@/components/ZScribeLogo";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  MessageSquare, Camera, BarChart3, Sparkles, Flame, ArrowRight, CheckCircle2, Target,
  BookOpen, FileText, Zap, Quote, AlertTriangle, Download,
} from "lucide-react";
import { subjects } from "@/data/subjects";
import { syllabi } from "@/data/syllabi";
import {
  checkForAppUpdate,
  getAppUpdateNotice,
  openAppUpdate,
  subscribeToAppUpdateNotice,
  type AppUpdateNotice,
} from "@/native/updateNotifications";
import TryQuestion from "@/components/landing/TryQuestion";
import PaperScrollStory from "@/components/landing/PaperScrollStory";
import WorkbookShowcase from "@/components/landing/WorkbookShowcase";

const fade = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true } };

const method = [
  { icon: BookOpen, title: "Learn", desc: "Short, syllabus-aligned notes with only what the examiner wants." },
  { icon: Target, title: "Practise", desc: "Original LGCSE-style questions for every subtopic, in sets of five." },
  { icon: CheckCircle2, title: "Get marked", desc: "Examiner-style marking that credits meaning, not memorised wording." },
  { icon: Flame, title: "Improve", desc: "Weak spots resurface until they become strengths." },
];

const signupSteps = [
  ["Create your account", "Enter your name, school, email and password, then tap Create Account."],
  ["Open your email", "Look for a Z-Scribe confirmation email — check Spam, Junk or Promotions too."],
  ["Tap the link", "Open the email and tap the confirm link."],
  ["Sign in & set up your device", "Come back, sign in, and set up fingerprint/Face ID for one-tap sign-in."],
];

const HeroMockup = () => (
  <motion.div
    initial={{ opacity: 0, y: 30, rotate: -2 }}
    animate={{ opacity: 1, y: 0, rotate: 0 }}
    transition={{ duration: 0.8, delay: 0.2 }}
    className="relative mx-auto w-full max-w-sm"
  >
    <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-primary/30 to-glow-accent/20 blur-3xl" />
    <div className="relative space-y-3 rounded-3xl border border-border/50 bg-card/80 p-5 shadow-2xl backdrop-blur-xl">
      <span className="absolute -top-3 right-4 rounded-full border border-border/60 bg-background px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Example screen · sample data
      </span>
      <div className="flex items-center gap-4">
        <div className="relative h-20 w-20">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
            <circle cx="60" cy="60" r="50" fill="none" strokeWidth="12" className="stroke-secondary" />
            <motion.circle cx="60" cy="60" r="50" fill="none" strokeWidth="12" strokeLinecap="round"
              className="stroke-primary" strokeDasharray={314}
              initial={{ strokeDashoffset: 314 }} animate={{ strokeDashoffset: 314 * 0.26 }}
              transition={{ duration: 1.4, delay: 0.6 }} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-heading text-xl font-bold">74</span>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Exam readiness (example)</p>
          <p className="text-sm font-semibold">Your score builds as you practise</p>
          <p className="text-[11px] text-muted-foreground">Illustrative numbers, not a real student</p>
        </div>
      </div>
      <div className="rounded-2xl bg-secondary/50 p-3">
        <p className="text-[11px] text-muted-foreground">Biology · Animal Nutrition</p>
        <p className="mt-1 text-sm">Define <b>digestion</b>.</p>
        <div className="mt-2 flex items-start gap-2 rounded-xl bg-stat-green/10 p-2 text-[11px] text-stat-green">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          2/2 — you explained breakdown into small, soluble molecules. Nice.
        </div>
      </div>
      <div className="flex items-center gap-2 rounded-2xl bg-primary/10 p-3 text-xs text-primary">
        <Zap className="h-4 w-4" /> Next move: 5 questions on Enzymes
      </div>
    </div>
  </motion.div>
);

const Landing = () => {
  const navigate = useNavigate();
  const apkDownloadUrl = "https://github.com/sagy-phiri/z-scribe-hub/releases/latest/download/Z-Scribe.apk";
  const [updateNotice, setUpdateNotice] = useState<AppUpdateNotice | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(Capacitor.isNativePlatform());
  const [updateCheckFailed, setUpdateCheckFailed] = useState(false);
  const subjectList = Object.values(subjects);
  const go = () => navigate("/auth");

  const checkForUpdates = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateCheckFailed(false);
    try {
      await checkForAppUpdate();
    } catch (error) {
      setUpdateCheckFailed(true);
      console.error("Could not check for app updates", error);
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    setUpdateNotice(getAppUpdateNotice());
    const unsubscribe = subscribeToAppUpdateNotice(() => setUpdateNotice(getAppUpdateNotice()));
    void checkForUpdates();
    return unsubscribe;
  }, [checkForUpdates]);

  return (
    <div className="landing-graphite relative min-h-screen overflow-x-clip bg-background text-foreground pb-[env(safe-area-inset-bottom)]">
      <Helmet><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap" /></Helmet>
      <Seo
        title="Z-Scribe — Free LGCSE Practice Questions & AI Marking | Lesotho"
        description="Free LGCSE study app for Lesotho students: practise one subtopic at a time with syllabus-aligned notes, AI marking and mock exams."
        path="/landing"
      />
      <AnimatedBackground />

      <main className="relative z-10">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <ZScribeLogo size={32} withWordmark linkTo="/" />
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={go}>Sign in</Button>
            <Button size="sm" onClick={go} className="hidden sm:inline-flex bg-brand-gradient text-brand-foreground">Start free</Button>
          </div>
        </header>

        {/* HERO */}
        <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 lg:grid-cols-2 lg:pt-16">
          <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-primary/25 via-accent/20 to-primary/10 blur-3xl" />
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
            className="text-center lg:text-left">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="h-3 w-3" /> Built for LGCSE students in Lesotho
            </div>
            <h1 className="mb-5 font-heading text-4xl font-bold leading-[1.15] tracking-tight pb-[0.1em] md:text-6xl">
              Stop guessing.
              <br />
              <span className="hero-gradient-text inline-block pb-[0.1em]">
                Know you're ready.
              </span>
            </h1>
            <p className="mx-auto mb-8 max-w-xl text-base text-muted-foreground md:text-lg lg:mx-0">
              Z-Scribe learns where you lose marks, then gives you the exact notes, questions and
              examiner feedback to fix it — one subtopic at a time.
            </p>
            <div className="mx-auto flex max-w-md flex-col gap-3 sm:flex-row lg:mx-0">
              <Button size="lg" onClick={go} className="bg-brand-gradient text-brand-foreground">Start studying free <ArrowRight className="h-4 w-4" /></Button>
              <Button size="lg" variant="outline"
                onClick={() => document.getElementById("try")?.scrollIntoView({ behavior: "smooth" })}>
                Try a question — no sign-up
              </Button>
            </div>
            <div className="mt-4 flex justify-center lg:justify-start">
              {Capacitor.isNativePlatform() ? (
                <Button
                  size="sm"
                  variant="link"
                  disabled={checkingUpdate}
                  onClick={() => {
                    if (updateNotice) {
                      void openAppUpdate().catch((error: unknown) => {
                        console.error("Could not open the app update download", error);
                      });
                    } else {
                      void checkForUpdates();
                    }
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Download className="h-4 w-4" /> {
                    updateNotice
                      ? "Update app"
                      : checkingUpdate
                        ? "Checking for updates"
                        : updateCheckFailed
                          ? "Retry update check"
                          : "Check for updates"
                  }
                </Button>
              ) : (
                <Button asChild size="sm" variant="link" className="text-muted-foreground hover:text-foreground">
                  <a href={apkDownloadUrl} download="Z-Scribe.apk">
                    <Download className="h-4 w-4" /> Download Android app (APK)
                  </a>
                </Button>
              )}
            </div>
            <div className="mt-8 flex items-center justify-center gap-6 text-xs text-muted-foreground lg:justify-start">
              <div><span className="block font-heading text-2xl font-bold text-foreground">{subjectList.length}</span>subjects</div>
              <div><span className="block font-heading text-2xl font-bold text-foreground">{syllabi.length}</span>official syllabi</div>
              <div><span className="block font-heading text-2xl font-bold text-foreground">24/7</span>AI tutor</div>
            </div>
          </motion.div>
          <HeroMockup />
        </section>

        <WorkbookShowcase subjects={subjectList} onStart={go} />

        {/* TRY IT */}
        <section id="try" className="mx-auto max-w-3xl px-5 pt-20">
          <motion.div {...fade} className="mb-8 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Try it now</p>
            <h2 className="font-heading text-3xl font-bold md:text-4xl">Answer a real LGCSE-style question</h2>
            <p className="mt-2 text-muted-foreground">No account needed. See how marks are awarded for meaning, not memorised wording.</p>
          </motion.div>
          <TryQuestion onStart={go} />
        </section>

        {/* Native-scroll 3D paper story and its in-flow trial/upload actions. */}
        <PaperScrollStory />
        <section id="method" className="mx-auto max-w-6xl px-5 pb-20 pt-8 md:pt-12">
          <motion.div {...fade} className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">The method</p>
            <h2 className="font-heading text-3xl font-bold md:text-5xl">What you do inside Z-Scribe</h2>
            <p className="mt-3 text-muted-foreground">Pick a subject → open a subtopic → read the summary → answer 5 questions → read the examiner feedback.</p>
          </motion.div>
          <div className="relative grid gap-4 md:grid-cols-4">
            <div className="absolute left-0 right-0 top-8 hidden h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent md:block" />
            {method.map((m, i) => (
              <motion.div key={m.title} {...fade} transition={{ delay: i * 0.1 }} className="relative text-center">
                <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-card shadow-lg">
                  <m.icon className="h-6 w-6 text-primary" strokeWidth={1.75} />
                  <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{i + 1}</span>
                </div>
                <h3 className="mb-1 font-heading text-lg font-bold">{m.title}</h3>
                <p className="mx-auto max-w-[220px] text-sm text-muted-foreground">{m.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* BENTO */}
        <section className="mx-auto max-w-6xl px-5 pb-20">
          <motion.h2 {...fade} className="mb-10 text-center font-heading text-3xl font-bold md:text-4xl">
            One app. Every tool you need.
          </motion.h2>
          <div className="grid auto-rows-[minmax(160px,auto)] gap-4 md:grid-cols-3">
            <motion.div {...fade} className="rounded-3xl border border-border/50 bg-gradient-to-br from-primary/15 to-card/60 p-6 backdrop-blur md:col-span-2 md:row-span-2">
              <MessageSquare className="mb-4 h-8 w-8 text-primary" strokeWidth={1.75} />
              <h3 className="mb-2 font-heading text-2xl font-bold">An AI tutor that knows your syllabus</h3>
              <p className="max-w-md text-muted-foreground">
                Ask anything, any time. It explains step by step, quizzes you, and knows which topics you find hard.
              </p>
              <div className="mt-6 max-w-md space-y-2 text-sm">
                <div className="ml-auto w-fit rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">Why does a leaf need stomata?</div>
                <div className="w-fit rounded-2xl rounded-bl-sm bg-secondary px-4 py-2">They let CO₂ in for photosynthesis and let O₂ and water vapour out. Want a quick question on it?</div>
                <p className="text-[11px] text-muted-foreground">Example conversation</p>
              </div>
            </motion.div>
            {[
              { icon: Camera, t: "Snap & solve", d: "Photograph any question for a worked solution." },
              { icon: BarChart3, t: "Progress tracking", d: "See your accuracy and weak subtopics, subject by subject." },
              { icon: FileText, t: "Mock exam papers", d: "Full timed papers, marked like the real thing." },
              { icon: Sparkles, t: "Smart summaries", d: "Every subtopic, with a hook, key ideas and exam tips." },
            ].map((f, i) => (
              <motion.div key={f.t} {...fade} transition={{ delay: i * 0.06 }}
                className="rounded-3xl border border-border/50 bg-card/60 p-6 backdrop-blur transition-all hover:-translate-y-1 hover:border-primary/40">
                <f.icon className="mb-3 h-6 w-6 text-primary" strokeWidth={1.75} />
                <h3 className="mb-1 font-semibold">{f.t}</h3>
                <p className="text-sm text-muted-foreground">{f.d}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* FOUNDER */}
        <section className="mx-auto max-w-4xl px-5 pb-20">
          <motion.figure {...fade} className="relative rounded-3xl border border-border/50 bg-card/60 p-8 backdrop-blur md:p-12">
            <Quote className="absolute -top-5 left-8 h-10 w-10 rounded-xl bg-primary p-2 text-primary-foreground" />
            <blockquote className="font-heading text-xl leading-relaxed md:text-2xl">
              "Top achievers don't just read notes — they practise topic by topic until the exam pattern feels
              familiar. I did it by hand with friends and it worked, but it was slow. Z-Scribe makes it easy for every LGCSE student."
            </blockquote>
            <figcaption className="mt-6 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">Rethabile Phiri</span> · Founder, a Mosotho student
            </figcaption>
          </motion.figure>
        </section>

        {/* STUDENT STORIES */}
        <section className="mx-auto max-w-3xl px-5 pb-20 text-center">
          <h2 className="mb-3 font-heading text-2xl font-bold md:text-3xl">Student stories</h2>
          <p className="mx-auto max-w-xl text-sm text-muted-foreground">
            Z-Scribe is new, so we only share real stories from students who agree to be featured — no made-up reviews.
            Using Z-Scribe? We'd love to hear how it's helping you.
          </p>
          <Button variant="outline" className="mt-5" asChild>
            <a href="mailto:saggyphiri@outlook.com?subject=My%20Z-Scribe%20story">Share your story</a>
          </Button>
        </section>

        {/* SIGN-UP HELP */}
        <section className="mx-auto max-w-3xl px-5 pb-20">
          <h2 className="mb-6 text-center font-heading text-2xl font-bold md:text-3xl">Need help signing up?</h2>
          <Accordion type="single" collapsible className="rounded-2xl border border-border/50 bg-card/60 px-5 backdrop-blur">
            {signupSteps.map(([t, d], i) => (
              <AccordionItem key={t} value={t} className={i === signupSteps.length - 1 ? "border-b-0" : ""}>
                <AccordionTrigger className="text-left text-sm">
                  <span><span className="mr-2 text-primary">{i + 1}.</span>{t}</span>
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">{d}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <AlertTriangle className="h-3.5 w-3.5 text-destructive" /> Use a real email you can open, or the link won't reach you.
          </p>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-5xl px-5 pb-20">
          <motion.div {...fade}
            className="relative overflow-hidden rounded-[2rem] bg-brand-gradient p-10 text-center text-brand-foreground md:p-16">
            <h2 className="mb-4 font-heading text-3xl font-bold md:text-5xl">Your LGCSE starts today.</h2>
            <p className="mx-auto mb-8 max-w-xl opacity-90">One topic. Five questions. Real feedback. Repeat until you're ready.</p>
            <Button size="lg" variant="secondary" className="px-10" onClick={go}>
              Join Z-Scribe free <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/50 px-5 py-6 text-center">
        <p className="text-[10px] tracking-widest text-muted-foreground">
          BY <span className="font-semibold text-foreground">RETHABILE PHIRI</span> • Z-Scribe LGCSE Study Hub
        </p>
      </footer>
    </div>
  );
};

export default Landing;
