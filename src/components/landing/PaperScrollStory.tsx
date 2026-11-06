import { lazy, Suspense, useEffect, useRef, useState } from "react";
const PaperStory3D = lazy(() => import("./PaperStory3D"));

function useWebGL() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    try { const c = document.createElement("canvas"); setOk(!!(c.getContext("webgl2") || c.getContext("webgl"))); } catch { setOk(false); }
  }, []);
  return ok;
}
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, useReducedMotion, useMotionValue, useMotionValueEvent, type MotionValue } from "framer-motion";
import { ArrowRight, Upload, Check, X, ScanLine, Layers3, ChartNoAxesCombined } from "lucide-react";
import { Button } from "@/components/ui/button";
import StudentText from "@/components/StudentText";
import { PracticePartCard, PracticeScenario, type PracticePart, type PracticePartResult } from "@/components/PracticePartCard";

const DEMO_PART: PracticePart = { id: "demo", part_label: "a", order_index: 0, command_word: "Find", question_text: "Show that \\(x^2 - 5x - 14 = 0\\) and find the length of the rectangle.", marks: 4, model_answer: null };
const DEMO_ANSWER = "x(x - 5) = 14 so x² - 5x - 14 = 0\n(x - 7)(x + 2) = 0\nx = 7 or x = -2\nLength = 7";
const DEMO_RESULT: PracticePartResult = { awarded: 3, max: 4, status: "partial", matched: ["Forms the equation \\(x^2 - 5x - 14 = 0\\)", "Factorises correctly (M1)", "Finds \\(x = 7\\), rejects \\(x = -2\\)"], missing: ["Units: length = 7 cm"], modelAnswer: null, mistakes: [], feedback: "Strong method. You lost one mark for leaving out the units." };

const ACTS = [
  { icon: Layers3, label: "01 / Deconstruct", title: "Stop treating past papers like monoliths.", text: "Extract, separate and sort individual sub-questions into fine-grained syllabus subtopics." },
  { icon: ScanLine, label: "02 / Examine", title: "Real examiner marking. Not generic AI chat.", text: "Examiner-style feedback credits mathematical meaning, with discrete method and accuracy mark points." },
  { icon: ChartNoAxesCombined, label: "03 / Master", title: "Every lost mark becomes your next move.", text: "See the subtopics that need attention. Practise with purpose, one question at a time." },
];
const CARDS = [
  { q: "1(a)", code: "2.4", topic: "Quadratics", text: "Solve \\(x^2 - 5x - 14 = 0\\).", x: -53, y: -100, r: -9 },
  { q: "2(b)", code: "4.6", topic: "Circle theorems", text: "Find the angle at the centre of the circle.", x: 51, y: -50, r: 8 },
  { q: "3(c)", code: "9", topic: "Probability", text: "Find the probability of choosing two red counters.", x: -49, y: 92, r: -5 },
  { q: "4(a)", code: "6", topic: "Trigonometry", text: "Calculate the length of the opposite side.", x: 50, y: 132, r: 6 },
];
const STEPS = [
  { line: "\\(x^2 - 5x - 14 = 0\\)", badge: "B1", ok: true, note: "Correct equation", start: 0.36 },
  { line: "\\( (x - 7)(x + 2) = 0\\)", badge: "M1", ok: true, note: "Method credited", start: 0.43 },
  { line: "\\(x = 7\\) or \\(x = -2\\)", badge: "A1", ok: true, note: "Both roots correct", start: 0.50 },
  { line: "Length = 7", badge: "A0", ok: false, note: "−1 mark: missing units (cm)", start: 0.57 },
];
const TOPICS = [{ name: "Trigonometry", from: 55, to: 61 }, { name: "Probability", from: 42, to: 48 }, { name: "Quadratics", from: 68, to: 92 }];

function Callout({ p, index }: { p: MotionValue<number>; index: number }) {
  const a = ACTS[index];
  const ranges = index === 0 ? [0, 0.23, 0.28, 1] : index === 1 ? [0.28, 0.33, 0.67, 0.71] : [0, 0.71, 0.76, 1];
  const opacity = useTransform(p, ranges, index === 0 ? [1, 1, 0, 0] : index === 1 ? [0, 1, 1, 0] : [0, 0, 1, 1]);
  const y = useTransform(p, ranges, index === 0 ? [0, 0, -10, -10] : index === 1 ? [12, 0, 0, -10] : [12, 12, 0, 0]);
  const visibility = useTransform(opacity, v => v < 0.01 ? "hidden" : "visible");
  return <motion.div style={{ opacity, y, visibility }} className="absolute inset-0 flex flex-col items-center justify-center text-center">
    <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase text-accent"><a.icon size={14} strokeWidth={1.75} />{a.label}</p>
    <h2 className="max-w-3xl font-heading text-2xl font-semibold leading-tight sm:text-3xl lg:text-4xl">{a.title}</h2>
    <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">{a.text}</p>
  </motion.div>;
}

function QuestionCard({ p, c, i }: { p: MotionValue<number>; c: typeof CARDS[number]; i: number }) {
  const x = useTransform(p, [0.04, 0.21, 0.28, 0.34], ["0%", `${c.x * 0.86}%`, `${c.x * 0.86}%`, "0%"]);
  const y = useTransform(p, [0.04, 0.21, 0.28, 0.34], [i * 3, c.y, c.y, 0]);
  const rotateZ = useTransform(p, [0.04, 0.21, 0.34], [0, c.r, 0]);
  const rotateX = useTransform(p, [0.04, 0.21, 0.34], [16, -5 + i * 3, 0]);
  const z = useTransform(p, [0.04, 0.21, 0.34], [-i * 8, 28 + i * 34, 0]);
  const opacity = useTransform(p, [0.03, 0.09, 0.26, 0.33], [0, 1, 1, 0]);
  const badgeO = useTransform(p, [0.13, 0.22], [0, 1]);
  return <motion.div style={{ x, y, z, rotateZ, rotateX, opacity }} className="story-question paper-story-surface absolute rounded-lg border border-border bg-card/90 p-4">
    <div className="flex justify-between border-b border-border pb-2 text-[10px] font-semibold text-muted-foreground"><span>0580/42</span><span>Q{c.q}</span></div>
    <StudentText className="my-3 min-h-12 font-serif text-sm">{c.text}</StudentText>
    <motion.div style={{ opacity: badgeO }} className="story-metadata flex items-center gap-1.5 border-t border-accent/25 pt-2 text-[10px] font-medium text-accent"><span className="h-1 w-1 rounded-full bg-accent" />Topic {c.code} · {c.topic}</motion.div>
  </motion.div>;
}

function MarkStep({ p, s }: { p: MotionValue<number>; s: typeof STEPS[number] }) {
  const opacity = useTransform(p, [s.start, s.start + 0.035], [0, 1]);
  const scale = useTransform(p, [s.start, s.start + 0.035], [0.8, 1]);
  return <div className="story-working-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b border-border/60 py-2.5">
    <StudentText className="min-w-0 font-serif text-sm sm:text-lg">{s.line}</StudentText>
    <motion.span style={{ opacity, scale }} className={`story-mark flex items-center gap-1 rounded border px-2 py-1 font-body text-[11px] font-semibold ${s.ok ? "border-stat-green/40 bg-stat-green/10 text-stat-green" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>
      {s.ok ? <Check size={12} strokeWidth={1.75} /> : <X size={12} strokeWidth={1.75} />}{s.badge}
    </motion.span>
    <motion.span style={{ opacity }} className={`col-span-2 mt-1 text-[10px] sm:text-xs ${s.ok ? "text-muted-foreground" : "text-destructive"}`}>{s.note}</motion.span>
  </div>;
}

function TopicBar({ p, topic }: { p: MotionValue<number>; topic: typeof TOPICS[number] }) {
  const value = useTransform(p, [0.74, 0.93], [topic.from, topic.to]);
  const width = useTransform(value, v => `${v}%`);
  const label = useTransform(value, v => `${Math.round(v)}%`);
  return <div className="grid grid-cols-[94px_minmax(0,1fr)_34px] items-center gap-3 text-xs">
    <span>{topic.name}</span><div className="h-1.5 overflow-hidden rounded-full bg-muted"><motion.div style={{ width }} className={`h-full rounded-full ${topic.to < 50 ? "bg-destructive" : "bg-stat-green"}`} /></div><motion.span className="text-right text-muted-foreground">{label}</motion.span>
  </div>;
}

function Scene({ p, webgl = false }: { p: MotionValue<number>; webgl?: boolean }) {
  const glO = useTransform(p, [0.3, 0.36], [1, 0]);
  const glVis = useTransform(glO, v => v < 0.01 ? "hidden" : "visible");
  const paperX = useTransform(p, [0, 0.12], [15, 36]);
  const paperY = useTransform(p, [0, 0.12], [-12, -20]);
  const paperZ = useTransform(p, [0, 0.12], [-5, -14]);
  const lift = useTransform(p, [0, 0.12], [0, -32]);
  const paperO = useTransform(p, [0.055, 0.14], [1, 0]);
  const stapleY = useTransform(p, [0.02, 0.09], [0, -52]);
  const stapleR = useTransform(p, [0.02, 0.09], [0, -35]);
  const markO = useTransform(p, [0.27, 0.34, 0.68, 0.78], [0, 1, 1, 0]);
  const markScale = useTransform(p, [0.27, 0.35, 0.68, 0.78], [0.72, 1, 1, 0.23]);
  const markR = useTransform(p, [0.27, 0.35, 0.68, 0.78], [-8, 0, 0, -65]);
  const markY = useTransform(p, [0.68, 0.78], [0, -50]);
  const [marked, setMarked] = useState(p.get() > 0.5);
  useMotionValueEvent(p, "change", v => setMarked(prev => (v > 0.5) === prev ? prev : v > 0.5));
  const dashO = useTransform(p, [0.70, 0.79], [0, 1]);
  const dashS = useTransform(p, [0.70, 0.80, 1], [0.84, 1, 0.97]);
  const dashR = useTransform(p, [0.70, 0.81], [12, 0]);
  const readiness = useTransform(p, [0.75, 0.94], [68, 84]);
  const readinessText = useTransform(readiness, v => `${Math.round(v)}%`);
  const readinessW = useTransform(readiness, v => `${v}%`);
  const ringOffset = useTransform(readiness, v => 289 * (1 - v / 100));
  return <div className="story-scene relative isolate flex w-full flex-1 items-center justify-center" aria-hidden="true">
    <div className="story-floor absolute bottom-5 left-1/2 h-20 w-3/4 -translate-x-1/2" />
    {webgl && <motion.div style={{ opacity: glO, visibility: glVis }} className="absolute inset-0"><Suspense fallback={null}><PaperStory3D p={p} /></Suspense></motion.div>}
    {!webgl && <motion.div style={{ rotateX: paperX, rotateY: paperY, rotateZ: paperZ, y: lift, opacity: paperO }} className="story-booklet absolute">
      <span className="story-page-layer story-page-layer-back" /><span className="story-page-layer story-page-layer-mid" />
      <div className="story-paper relative rounded-sm border border-border p-5 sm:p-7">
        <motion.span style={{ y: stapleY, rotateZ: stapleR }} className="story-staple absolute left-5 top-2" />
        <p className="font-serif text-[11px] leading-snug">Cambridge Assessment<br />International Education</p>
        <div className="mt-4 border-b-2 border-foreground pb-3"><p className="font-serif text-xl font-bold">Cambridge IGCSE™</p>
          <div className="mt-3 flex justify-between text-xs font-bold"><span>MATHEMATICS</span><span>0580/42</span></div><p className="mt-1 text-[11px]">Paper 4 (Extended)</p><p className="mt-2 text-right text-[10px]">2 hours</p>
        </div>
        <p className="mt-4 text-[9px] font-semibold">ANSWER ALL QUESTIONS. SHOW YOUR WORKING.</p>
        <p className="mt-4 font-serif text-xs leading-relaxed"><b>1 (a)</b> A rectangle has length x cm and width (x − 5) cm. Its area is 14 cm².</p>
        <p className="mt-3 font-serif text-xs leading-relaxed">Show that <StudentText inline>{"\\(x^2 - 5x - 14 = 0\\)"}</StudentText> and find its length.</p>
        <p className="mt-2 text-right text-[10px]">[4]</p><div className="story-answer-lines mt-3 h-10" />
        <div className="mt-4 flex justify-between border-t border-border pt-2 text-[8px] text-muted-foreground"><span>ILLUSTRATIVE EXTRACT · Z-SCRIBE</span><span>1</span></div>
      </div>
    </motion.div>}
    {!webgl && CARDS.map((c, i) => <QuestionCard key={c.q} p={p} c={c} i={i} />)}
    <motion.div style={{ opacity: markO, scale: markScale, rotateX: markR, y: markY }} className="story-marked absolute space-y-3 rounded-3xl border border-border/50 bg-card/95 p-4 shadow-2xl sm:p-5">
      <div className="flex items-center justify-between text-[11px] font-semibold"><span className="text-primary">0580/42 · Quadratics</span><span className="text-muted-foreground">Question 1</span></div>
      <PracticeScenario>{"A rectangle has length \\(x\\) cm and width \\((x - 5)\\) cm. Its area is 14 cm²."}</PracticeScenario>
      <PracticePartCard part={DEMO_PART} answer={DEMO_ANSWER} onAnswerChange={() => {}} disabled result={marked ? DEMO_RESULT : undefined} />
    </motion.div>
    <motion.div style={{ opacity: dashO, scale: dashS, rotateX: dashR }} className="story-dashboard paper-story-surface absolute rounded-lg border border-stat-green/30 bg-card/95 p-5 sm:p-7">
      <div className="mb-5 flex items-center justify-between border-b border-border pb-3"><span className="flex items-center gap-2 font-heading text-sm font-semibold"><ChartNoAxesCombined size={16} className="text-accent" />Your mastery</span><span className="text-[10px] text-muted-foreground">MATHEMATICS</span></div>
      <div className="flex items-center gap-5"><div className="relative h-28 w-28 shrink-0"><svg viewBox="0 0 110 110" className="h-full w-full -rotate-90"><circle cx="55" cy="55" r="46" fill="none" strokeWidth="5" className="stroke-muted" /><motion.circle cx="55" cy="55" r="46" fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray="289" style={{ strokeDashoffset: ringOffset }} className="stroke-stat-green" /></svg><motion.span className="absolute inset-0 flex items-center justify-center font-heading text-3xl font-semibold text-stat-green">{readinessText}</motion.span></div><div><p className="text-sm font-semibold">Syllabus readiness</p><p className="mt-2 text-xs text-muted-foreground">From 68% · example progress</p><p className="mt-3 flex items-center gap-1 text-xs text-stat-green"><Check size={13} />Method marks secured</p></div></div>
      <div className="my-4 h-1 overflow-hidden rounded-full bg-muted"><motion.div style={{ width: readinessW }} className="h-full bg-stat-green" /></div>
      <div className="mb-3 flex justify-between text-[10px] font-semibold uppercase text-muted-foreground"><span>Subtopic readiness</span><span>Focus next</span></div><div className="space-y-4">{TOPICS.map(topic => <TopicBar key={topic.name} p={p} topic={topic} />)}</div>
      <p className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">Next move <ArrowRight className="mx-1 inline h-3 w-3 text-accent" /> Probability practice</p>
    </motion.div>
  </div>;
}

function StaticAct({ index }: { index: number }) {
  const p = useMotionValue(index === 0 ? 0 : index === 1 ? 0.67 : 1);
  return <div className="story-static-act relative flex flex-col items-center px-4 py-8"><div className="relative h-40 w-full"><Callout p={p} index={index} /></div><Scene p={p} /></div>;
}

export default function PaperScrollStory() {
  const ref = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const webgl = useWebGL();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 180, damping: 32, mass: 0.18 });
  const trackWidth = useTransform(p, v => `${v * 100}%`);
  const tryQuestion = () => document.getElementById("try")?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  return <section className="paper-story relative mt-16 bg-background text-foreground" aria-label="From past paper to subtopic mastery">
    <div className="sr-only"><h2>From past paper to subtopic mastery</h2><p>An illustrative Cambridge-style paper separates into subtopic questions. A worked answer earns 3 of 4 marks, with a missing-units warning. Example readiness rises from 68% to 84%. These are illustrative, not official paper or live student results.</p></div>
    <section ref={ref} className={reducedMotion ? "relative" : "relative h-[230svh]"} data-paper-story-track data-story-mode={reducedMotion ? "static" : webgl ? "webgl" : "2.5d"}>
      {reducedMotion ? ACTS.map((_, index) => <StaticAct key={index} index={index} />) : <div className="story-sticky sticky top-0 flex h-[100svh] flex-col items-center overflow-clip px-4 py-5 sm:py-8">
        <div className="relative z-10 mx-auto h-36 w-full max-w-4xl shrink-0 sm:h-40">{ACTS.map((_, index) => <Callout key={index} p={p} index={index} />)}</div>
        <Scene p={p} webgl={webgl} />
        <div className="z-10 mx-auto w-full max-w-lg shrink-0 pt-3"><div className="mb-3 h-px overflow-hidden bg-border"><motion.div style={{ width: trackWidth }} className="h-full bg-accent" /></div><p className="text-center text-[9px] leading-relaxed text-muted-foreground sm:text-[10px]">Illustrative paper, syllabus tags, marking & progress · not an official Cambridge paper</p></div>
      </div>}
    </section>
    <div className="relative mx-auto max-w-3xl px-5 pb-12 pt-8 text-center">
      <p className="mb-4 text-sm text-muted-foreground">Your paper. Your weak spots. Your next step.</p>
      <div className="flex flex-col justify-center gap-3 sm:flex-row"><Button size="lg" asChild><Link to="/paper-practice"><Upload size={16} strokeWidth={1.75} />Upload Past Paper</Link></Button><Button size="lg" variant="outline" onClick={tryQuestion}>Try Free Question — No Sign Up<ArrowRight size={16} strokeWidth={1.75} /></Button></div>
    </div>
  </section>;
}
