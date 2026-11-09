import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, useReducedMotion, useMotionValue, useMotionValueEvent, type MotionValue } from "framer-motion";
import { ArrowRight, Upload, ScanLine, Layers3, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import StudentText from "@/components/StudentText";
import { PracticePartCard, PracticeScenario, type PracticePart, type PracticePartResult } from "@/components/PracticePartCard";

const DEMO_PART: PracticePart = { id: "demo", part_label: "a", order_index: 0, command_word: "Find", question_text: "Show that \\(x^2 - 5x - 14 = 0\\) and find the length of the rectangle.", marks: 4, model_answer: null };
const DEMO_ANSWER = "x(x - 5) = 14 so x² - 5x - 14 = 0\n(x - 7)(x + 2) = 0\nx = 7 or x = -2\nLength = 7";
const DEMO_RESULT: PracticePartResult = { awarded: 3, max: 4, status: "partial", matched: ["Forms the equation \\(x^2 - 5x - 14 = 0\\)", "Factorises correctly to find the roots", "Finds \\(x = 7\\), rejects \\(x = -2\\)"], missing: ["Give the units: 7 cm"], modelAnswer: "\\(x(x-5)=14 \\Rightarrow x^2-5x-14=0\\), \\((x-7)(x+2)=0\\), so length \\(= 7\\) cm", mistakes: [], feedback: "Strong method. You lost one mark for leaving out the units." };

const ACTS = [
  { icon: ScanLine, label: "01 / Upload & scan", title: "Upload any past paper.", text: "Z-Scribe reads every page and separates each question and sub-part." },
  { icon: Layers3, label: "02 / Classify", title: "Every question, sorted by subtopic.", text: "Each part is matched to its exact syllabus subtopic, so you practise what matters." },
  { icon: Sparkles, label: "03 / Answer & get marked", title: "Answer. Get marked by AI. Earn XP.", text: "Examiner-style marking credits your meaning, shows the model answer and rewards progress." },
];
const QUESTIONS = [
  { q: "1(a)", topic: "Quadratics", text: "Solve \\(x^2 - 5x - 14 = 0\\).", col: 0 },
  { q: "3(b)", topic: "Quadratics", text: "Factorise \\(2x^2 + 7x + 3\\).", col: 0 },
  { q: "2(a)", topic: "Circle theorems", text: "Find angle \\(AOB\\).", col: 1 },
  { q: "5(c)", topic: "Circle theorems", text: "Give a reason for your answer.", col: 1 },
  { q: "4(a)", topic: "Probability", text: "Find P(two red counters).", col: 2 },
  { q: "6(b)", topic: "Probability", text: "Complete the tree diagram.", col: 2 },
];
const GROUPS = ["Quadratics", "Circle theorems", "Probability"];

function Callout({ p, index }: { p: MotionValue<number>; index: number }) {
  const a = ACTS[index];
  const r = [[0, 0, 0.26, 0.3], [0.27, 0.31, 0.47, 0.51], [0.48, 0.52, 1, 1]][index];
  const opacity = useTransform(p, r, index === 0 ? [1, 1, 1, 0] : index === 2 ? [0, 1, 1, 1] : [0, 1, 1, 0]);
  const y = useTransform(opacity, v => (1 - v) * 10);
  const visibility = useTransform(opacity, v => (v < 0.01 ? "hidden" : "visible"));
  return <motion.div style={{ opacity, y, visibility }} className="absolute inset-0 flex flex-col items-center justify-center text-center">
    <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase text-primary"><a.icon size={14} strokeWidth={1.75} />{a.label}</p>
    <h2 className="max-w-3xl font-heading text-2xl font-semibold leading-tight sm:text-3xl lg:text-4xl">{a.title}</h2>
    <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">{a.text}</p>
  </motion.div>;
}

function ExamSheet({ page, p, start }: { page: number; p: MotionValue<number>; start: number }) {
  const scanY = useTransform(p, [start, start + 0.1], ["0%", "100%"]);
  const scanO = useTransform(p, [start - 0.005, start, start + 0.1, start + 0.11], [0, 1, 1, 0]);
  const doneO = useTransform(p, [start + 0.1, start + 0.12], [0, 1]);
  return <div className="exam-sheet relative h-full w-full overflow-hidden rounded-[3px] p-5 sm:p-6">
    <div className="flex items-start justify-between text-[8px] sm:text-[9px]"><span className="font-semibold">Cambridge IGCSE™</span><span className="flex gap-[2px]">{Array.from({ length: 18 }).map((_, i) => <span key={i} className="exam-ink inline-block h-3" style={{ width: i % 3 ? 1 : 2 }} />)}</span></div>
    {page === 1 ? <>
      <div className="exam-rule mt-3 border-b-2 pb-2"><p className="font-serif text-base font-bold sm:text-lg">MATHEMATICS</p><div className="flex justify-between text-[9px] font-semibold"><span>Paper 4 (Extended)</span><span>0580/42</span></div></div>
      <p className="mt-3 font-serif text-[10px] leading-relaxed sm:text-[11px]"><b>1 (a)</b> A rectangle has length <i>x</i> cm and width (<i>x</i> − 5) cm. Its area is 14 cm².</p>
      <p className="mt-1.5 pl-5 font-serif text-[10px] leading-relaxed sm:text-[11px]">Show that <StudentText inline>{"\\(x^2 - 5x - 14 = 0\\)"}</StudentText> and find the length.</p>
      <p className="text-right text-[9px] font-semibold">[4]</p>
      <div className="exam-lines mt-1 h-10" />
      <p className="mt-3 font-serif text-[10px] leading-relaxed sm:text-[11px]"><b>2 (a)</b> <i>A</i> and <i>B</i> lie on a circle, centre <i>O</i>. Find angle <i>AOB</i>.</p>
      <p className="text-right text-[9px] font-semibold">[2]</p>
    </> : <>
      <p className="mt-4 font-serif text-[10px] leading-relaxed sm:text-[11px]"><b>4 (a)</b> A bag contains 5 red and 3 blue counters. Two are taken at random without replacement.</p>
      <p className="mt-1.5 pl-5 font-serif text-[10px] sm:text-[11px]">Find the probability that both are red.</p>
      <p className="text-right text-[9px] font-semibold">[3]</p>
      <div className="exam-lines mt-1 h-10" />
      <p className="mt-3 font-serif text-[10px] leading-relaxed sm:text-[11px]"><b>5 (b)</b> Factorise completely <StudentText inline>{"\\(2x^2 + 7x + 3\\)"}</StudentText>.</p>
      <p className="text-right text-[9px] font-semibold">[2]</p>
    </>}
    <div className="absolute bottom-3 left-5 right-5 flex justify-between text-[7px] sm:text-[8px]"><span>© UCLES · illustrative extract</span><span className="font-semibold">{page === 1 ? "[Turn over" : page}</span></div>
    <motion.div style={{ top: scanY, opacity: scanO }} className="scan-beam pointer-events-none absolute left-0 right-0 h-16 -translate-y-full" />
    <motion.div style={{ opacity: doneO }} className="absolute right-3 top-8 rounded-full bg-primary px-2 py-0.5 text-[9px] font-semibold text-primary-foreground">✓ {page === 1 ? "4" : "3"} parts found</motion.div>
  </div>;
}

function Chip({ p, c, i }: { p: MotionValue<number>; c: typeof QUESTIONS[number]; i: number }) {
  const row = QUESTIONS.filter(x => x.col === c.col).indexOf(c);
  const tx = (c.col - 1) * 104;
  const ty = -40 + row * 58;
  const x = useTransform(p, [0.29, 0.38], [`${(i % 2 ? 30 : -30)}%`, `${tx}%`]);
  const y = useTransform(p, [0.29, 0.38], [(i - 2.5) * 22, ty]);
  const opacity = useTransform(p, [0.27, 0.31, 0.47, 0.51], [0, 1, 1, 0]);
  return <motion.div style={{ x, y, opacity }} className="absolute w-[30%] max-w-[210px] rounded-xl border border-border bg-card p-2.5 shadow-md">
    <div className="flex justify-between text-[9px] font-semibold text-muted-foreground"><span>Q{c.q}</span><span className="text-primary">{c.topic}</span></div>
    <StudentText className="mt-1 text-[11px] leading-snug">{c.text}</StudentText>
  </motion.div>;
}

function Scene({ p }: { p: MotionValue<number> }) {
  const papersO = useTransform(p, [0.26, 0.31], [1, 0]);
  const papersS = useTransform(p, [0.26, 0.31], [1, 0.9]);
  const sheet2X = useTransform(p, [0, 0.12], ["0%", "56%"]);
  const sheet1X = useTransform(p, [0, 0.12], ["0%", "-56%"]);
  const groupsO = useTransform(p, [0.33, 0.38, 0.47, 0.51], [0, 1, 1, 0]);
  const panelO = useTransform(p, [0.49, 0.54], [0, 1]);
  const panelY = useTransform(p, [0.49, 0.54], [24, 0]);
  const xpO = useTransform(p, [0.86, 0.9], [0, 1]);
  const xpS = useTransform(p, [0.86, 0.9, 0.93], [0.6, 1.12, 1]);
  const [typed, setTyped] = useState(0);
  const [marked, setMarked] = useState(false);
  useMotionValueEvent(p, "change", v => {
    const n = Math.round(Math.min(1, Math.max(0, (v - 0.55) / 0.2)) * DEMO_ANSWER.length);
    setTyped(prev => (prev === n ? prev : n));
    setMarked(prev => (v > 0.79) === prev ? prev : v > 0.79);
  });
  const vis = (m: MotionValue<number>) => useTransform(m, v => (v < 0.01 ? "hidden" : "visible"));
  return <div className="relative flex w-full flex-1 items-center justify-center" aria-hidden="true">
    <motion.div style={{ opacity: papersO, scale: papersS, visibility: vis(papersO) }} className="absolute aspect-[1/1.414] h-[min(62svh,560px)] max-w-[44vw]">
      <motion.div style={{ x: sheet2X }} className="absolute inset-0 rotate-[1.5deg]"><ExamSheet page={2} p={p} start={0.14} /></motion.div>
      <motion.div style={{ x: sheet1X }} className="absolute inset-0 -rotate-[1deg]"><ExamSheet page={1} p={p} start={0.02} /></motion.div>
    </motion.div>
    <motion.div style={{ opacity: groupsO, visibility: vis(groupsO) }} className="absolute inset-x-0 top-[8%] flex justify-center gap-[4%]">
      {GROUPS.map(g => <div key={g} className="w-[30%] max-w-[210px] rounded-full border border-primary/30 bg-primary/10 py-1 text-center text-[10px] font-semibold text-primary sm:text-xs">{g}</div>)}
    </motion.div>
    {QUESTIONS.map((c, i) => <Chip key={c.q} p={p} c={c} i={i} />)}
    <motion.div style={{ opacity: panelO, y: panelY, visibility: vis(panelO) }} className="relative w-full max-w-xl space-y-3 rounded-3xl border border-border/60 bg-card p-4 shadow-2xl sm:p-5">
      <div className="flex items-center justify-between text-[11px] font-semibold"><span className="text-primary">Mathematics · Quadratics</span><span className="text-muted-foreground">0580/42 · Q1</span></div>
      <PracticeScenario>{"A rectangle has length \\(x\\) cm and width \\((x - 5)\\) cm. Its area is 14 cm²."}</PracticeScenario>
      <PracticePartCard part={DEMO_PART} answer={DEMO_ANSWER.slice(0, typed)} onAnswerChange={() => {}} disabled result={marked ? DEMO_RESULT : undefined} />
      <motion.div style={{ opacity: xpO, scale: xpS }} className="absolute -right-2 -top-4 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-lg"><Zap size={14} strokeWidth={1.75} />+30 XP</motion.div>
    </motion.div>
  </div>;
}

export default function PaperScrollStory() {
  const ref = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 180, damping: 32, mass: 0.18 });
  const staticP = useMotionValue(1);
  const trackWidth = useTransform(p, v => `${v * 100}%`);
  const tryQuestion = () => document.getElementById("try")?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  return <section className="paper-story relative mt-16 bg-background text-foreground" aria-label="From past paper to AI-marked practice">
    <div className="sr-only"><h2>From past paper to AI-marked practice</h2><p>A student uploads a past paper. Z-Scribe scans it, classifies each question by syllabus subtopic, then the student answers in the practice card, is marked by AI, sees the model answer and earns XP. Illustrative example.</p></div>
    <section ref={ref} className={reducedMotion ? "relative" : "relative h-[300svh]"} data-paper-story-track>
      {reducedMotion ? <div className="flex flex-col items-center px-4 py-8"><div className="relative h-40 w-full"><Callout p={staticP} index={2} /></div><Scene p={staticP} /></div>
        : <div className="sticky top-0 flex h-[100svh] flex-col items-center overflow-clip px-4 py-5 sm:py-8">
          <div className="relative z-10 mx-auto h-36 w-full max-w-4xl shrink-0 sm:h-40">{ACTS.map((_, i) => <Callout key={i} p={p} index={i} />)}</div>
          <Scene p={p} />
          <div className="z-10 mx-auto w-full max-w-lg shrink-0 pt-3"><div className="mb-3 h-px overflow-hidden bg-border"><motion.div style={{ width: trackWidth }} className="h-full bg-primary" /></div><p className="text-center text-[9px] text-muted-foreground sm:text-[10px]">Illustrative example · not an official Cambridge paper</p></div>
        </div>}
    </section>
    <div className="relative mx-auto max-w-3xl px-5 pb-12 pt-8 text-center">
      <p className="mb-4 text-sm text-muted-foreground">Your paper. Sorted by subtopic. Marked in seconds.</p>
      <div className="flex flex-col justify-center gap-3 sm:flex-row"><Button size="lg" asChild><Link to="/paper-practice"><Upload size={16} strokeWidth={1.75} />Upload Past Paper</Link></Button><Button size="lg" variant="outline" onClick={tryQuestion}>Try Free Question — No Sign Up<ArrowRight size={16} strokeWidth={1.75} /></Button></div>
    </div>
  </section>;
}
