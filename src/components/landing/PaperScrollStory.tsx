import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, useReducedMotion, useMotionValue, useMotionValueEvent, type MotionValue } from "framer-motion";
import { ArrowRight, Upload, ScanLine, Layers3, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import StudentText from "@/components/StudentText";
import { PracticePartCard, PracticeScenario, type PracticePart, type PracticePartResult } from "@/components/PracticePartCard";

const DEMO_PART: PracticePart = { id: "demo", part_label: "a", order_index: 0, command_word: "Find", question_text: "Show that x² − 5x − 14 = 0, and find the length of the rectangle.", marks: 4, model_answer: null };
const DEMO_ANSWER = "x(x - 5) = 14 so x² - 5x - 14 = 0\n(x - 7)(x + 2) = 0\nx = 7 or x = -2\nLength = 7";
const DEMO_RESULT: PracticePartResult = { awarded: 3, max: 4, status: "partial", matched: ["Forms the equation x² − 5x − 14 = 0", "Factorises correctly to find the roots", "Finds x = 7 and rejects x = −2"], missing: ["Give the units: 7 cm"], modelAnswer: "x(x − 5) = 14, so x² − 5x − 14 = 0. (x − 7)(x + 2) = 0, so x = 7 or x = −2. The rectangle's length is 7 cm.", mistakes: [], feedback: "Strong method. You lost one mark for leaving out the units." };

const ACTS = [
  { icon: ScanLine, label: "01 / Upload & scan", title: "Upload any past paper.", text: "Z-Scribe reads every page and separates each question and sub-part." },
  { icon: Layers3, label: "02 / Classify", title: "Every question, sorted by subtopic.", text: "Each part is matched to its exact syllabus subtopic, so you practise what matters." },
  { icon: Sparkles, label: "03 / Answer & get marked", title: "Answer. Get marked by AI. Earn XP.", text: "Examiner-style marking credits your meaning, shows the model answer and rewards progress." },
];
const QUESTIONS = [
  { q: "1(a)", topic: "Quadratics", text: "Find the length of the rectangle.", col: 0 },
  { q: "2(b)", topic: "Circle theorems", text: "Find angle AOC and give a reason.", col: 1 },
  { q: "3(c)", topic: "Probability", text: "Find the probability that both counters are red.", col: 2 },
  { q: "4(a)", topic: "Trigonometry", text: "Calculate QR.", col: 3 },
];
const GROUPS = ["Quadratics", "Circle theorems", "Probability", "Trigonometry"];

function typedAnswerLength(scrollProgress: number) {
  const progress = Math.min(1, Math.max(0, (scrollProgress - 0.57) / 0.13));
  const easedProgress = progress < 0.5
    ? 2 * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  return Math.round(easedProgress * DEMO_ANSWER.length);
}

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

const DOTS = "." .repeat(400);
function AnswerLine({ mark }: { mark?: number }) {
  return <div className="mt-[22px] flex items-end gap-2 pl-[38px]"><span className="flex-1 overflow-hidden whitespace-nowrap leading-none tracking-[1px]">{DOTS}</span>{mark ? <span>[{mark}]</span> : <span className="w-[18px]" />}</div>;
}
function Barcode({ w = 150 }: { w?: number }) {
  return <span className="inline-flex h-[18px] items-stretch" style={{ width: w }}>{Array.from({ length: 46 }).map((_, i) => <span key={i} className="exam-ink" style={{ width: [1, 2, 1, 3, 1][i % 5], marginRight: [1, 2, 1, 1, 2][(i * 7) % 5] }} />)}</span>;
}
function Corners() {
  const c = "absolute h-[22px] w-[22px] border-[hsl(var(--exam-ink))]";
  return <><span className={`${c} left-[22px] top-[22px] border-l-[3px] border-t-[3px]`} /><span className={`${c} right-[40px] top-[22px] border-r-[3px] border-t-[3px]`} /><span className={`${c} bottom-[22px] left-[22px] border-b-[3px] border-l-[3px]`} /><span className={`${c} bottom-[22px] right-[40px] border-b-[3px] border-r-[3px]`} /></>;
}
function Page({ page }: { page: number }) {
  // Native A4 at 72dpi (595 × 842 pt), Arial like Cambridge papers; scaled to fit by the parent.
  return <div className="relative h-[842px] w-[595px] font-[Arial,Helvetica,sans-serif] text-[10.5px] leading-[1.35]" style={{ color: "hsl(var(--exam-ink))" }}>
    <Corners />
    <div className="absolute left-[70px] top-[8px] flex items-center gap-3 text-[7px]"><span>* 000080000000{page} *</span><span className="ml-[60px]">DFD</span></div>
    <div className="absolute left-[60px] top-[20px]"><Barcode /></div>
    {page === 1 ? <>
      <p className="absolute left-[315px] top-[25px] text-[16px] font-serif">CAMBRIDGE</p>
      <p className="absolute left-[316px] top-[42px] text-[8px]">International Education</p>
      <p className="absolute left-[57px] top-[82px] text-[18px] font-bold">Cambridge IGCSE<sup className="text-[8px]">™</sup></p>
      <div className="absolute left-[57px] right-[57px] top-[118px] text-[8px]">
        <div className="flex items-center gap-3"><span className="w-[60px]">CANDIDATE<br />NAME</span><span className="h-[34px] flex-1 border border-[hsl(var(--exam-ink)/.7)]" /></div>
        <div className="mt-2 flex items-center justify-between gap-5">
          <div className="flex items-center gap-3"><span className="w-[60px]">CENTRE<br />NUMBER</span><span className="flex h-[34px] w-[123px] border border-[hsl(var(--exam-ink)/.7)]">{[0, 1, 2, 3].map(i => <span key={i} className="border-r border-[hsl(var(--exam-ink)/.6)] last:border-r-0 flex-1" />)}</span></div>
          <div className="flex items-center gap-3"><span className="w-[60px]">CANDIDATE<br />NUMBER</span><span className="flex h-[34px] w-[99px] border border-[hsl(var(--exam-ink)/.7)]">{[0, 1, 2, 3].map(i => <span key={i} className="border-r border-[hsl(var(--exam-ink)/.6)] last:border-r-0 flex-1" />)}</span></div>
        </div>
      </div>
      <div className="absolute left-[57px] right-[57px] top-[228px] border-t border-[hsl(var(--exam-ink)/.6)] pt-1">
        <div className="flex justify-between text-[10px] font-bold"><span>MATHEMATICS</span><span>0580/42</span></div>
        <div className="mt-1 flex justify-between text-[9px]"><span>Paper 4 (Extended)</span><span>Oct/Nov 2025</span></div>
        <p className="mt-1 text-right text-[9px] font-bold">2 hours 30 minutes</p>
      </div>
      <div className="absolute left-[57px] right-[57px] top-[282px] text-[8px]">
        <p>You must answer on the question paper.</p>
        <p className="mt-3">You will need: Geometrical instruments, calculator</p>
        <p className="mt-4 font-bold">INSTRUCTIONS</p>
        <ul className="mt-1 space-y-[2px]">{["Answer all questions.", "Use a black or dark blue pen. You may use an HB pencil for any diagrams or graphs.", "Write your name, centre number and candidate number in the boxes at the top of the page.", "Write your answer to each question in the space provided.", "Do not use an erasable pen. Do not use correction fluid or tape.", "Do not write on any bar codes.", "You may use a calculator.", "You should show all your working and use appropriate units."].map(t => <li key={t} className="flex gap-2"><span>●</span>{t}</li>)}</ul>
        <p className="mt-3 font-bold">INFORMATION</p>
        <ul className="mt-1 space-y-1"><li className="flex gap-2"><span>●</span>The total mark for this paper is 130.</li><li className="flex gap-2"><span>●</span>The number of marks for each question or part question is shown in brackets [ ].</li></ul>
        <p className="mt-10 text-right">This document has <b>20</b> pages. Any blank pages are indicated.</p>
      </div>
      <div className="absolute left-[57px] right-[57px] top-[728px] border-t border-[hsl(var(--exam-ink)/.6)] pt-2 text-[7px]"><div className="flex justify-between"><span>© Z-Scribe · illustrative extract</span><span>0580/42/O/N/25</span></div></div>
      <p className="absolute bottom-[58px] right-[57px] text-[9px] font-bold">[Turn over</p>
    </> : <>
      <p className="absolute left-0 right-0 top-[38px] text-center text-[11px] font-bold">2</p>
      <div className="absolute left-[50px] right-[50px] top-[62px] text-[10.5px] leading-[1.35]">
        <p className="flex"><b className="w-[24px]">1</b><span>A rectangle has length <i>x</i> cm and width (<i>x</i> − 5) cm.</span></p>
        <p className="mt-1 pl-[24px]">The area of the rectangle is 14 cm².</p>
        <div className="relative mx-auto mt-5 h-[95px] w-[190px]">
          <span className="absolute left-[25px] right-[25px] top-[32px] h-[38px] border border-[hsl(var(--exam-ink))]" />
          <span className="absolute left-[80px] top-[6px]"><i>x</i> cm</span>
          <span className="absolute left-[126px] top-[47px]">(<i>x</i> − 5) cm</span>
          <span className="absolute left-[56px] top-[75px] text-[8px]">NOT TO SCALE</span>
        </div>
        <p className="mt-3 flex pl-[24px]"><b className="w-[32px]">(a)</b><span>Show that <i>x</i>² − 5<i>x</i> − 14 = 0, and find the length of the rectangle.</span></p>
        {[0, 1, 2, 3].map(i => <AnswerLine key={i} />)}<AnswerLine mark={4} />
        <p className="mt-7 flex pl-[24px]"><b className="w-[32px]">(b)</b><span>Find the perimeter of the rectangle.</span></p>
        {[0, 1].map(i => <AnswerLine key={i} />)}<AnswerLine mark={2} />
        <p className="mt-5 text-right font-bold">[Total: 6]</p>
      </div>
      <div className="absolute bottom-[42px] left-[50px] flex gap-[60px] text-[7.5px]"><span>© Z-Scribe · illustrative extract</span><span>0580/42/O/N/25</span></div>
    </>}
    {page === 2 && <div className="absolute bottom-0 right-[8px] top-0 flex flex-col justify-around">{[0, 1, 2, 3, 4].map(i => <span key={i} className="text-[6.5px] [writing-mode:vertical-rl] rotate-180">DO NOT WRITE IN THIS MARGIN</span>)}</div>}
  </div>;
}

function ExamSheet({ page, p, start }: { page: number; p: MotionValue<number>; start: number }) {
  const scanY = useTransform(p, [start, start + 0.1], ["0%", "100%"]);
  const scanO = useTransform(p, [start - 0.005, start, start + 0.1, start + 0.11], [0, 1, 1, 0]);
  const doneO = useTransform(p, [start + 0.1, start + 0.12], [0, 1]);
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useLayoutEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setK(el.clientWidth / 595)); ro.observe(el); return () => ro.disconnect(); }, []);
  return <div ref={box} className="exam-sheet relative h-full w-full overflow-hidden rounded-[2px]">
    <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${k})` }}><Page page={page} /></div>
    <motion.div style={{ top: scanY, opacity: scanO }} className="scan-beam pointer-events-none absolute left-0 right-0 h-16 -translate-y-full" />
    <motion.div style={{ opacity: doneO }} className="absolute right-3 top-8 rounded-full bg-primary px-2 py-0.5 text-[9px] font-semibold text-primary-foreground">✓ {page === 1 ? "Paper detected · 0580/42" : "4 questions found"}</motion.div>
  </div>;
}

function Chip({ p, c, i }: { p: MotionValue<number>; c: typeof QUESTIONS[number]; i: number }) {
  const row = QUESTIONS.filter(x => x.col === c.col).indexOf(c);
  const tx = (c.col - 1.5) * 100;
  const ty = -40 + row * 58;
  const x = useTransform(p, [0.29, 0.38], [`${(i % 2 ? 30 : -30)}%`, `${tx}%`]);
  const y = useTransform(p, [0.29, 0.38], [(i - 1.5) * 22, ty]);
  const opacity = useTransform(p, [0.27, 0.31, 0.47, 0.51], [0, 1, 1, 0]);
  return <motion.div style={{ x, y, opacity }} className="absolute w-[23%] max-w-[210px] rounded-xl border border-border bg-card p-2.5 shadow-md">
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
  const markingO = useTransform(p, [0.72, 0.725, 0.775, 0.78], [0, 1, 1, 0]);
  const papersVisibility = useTransform(papersO, v => (v < 0.01 ? "hidden" : "visible"));
  const groupsVisibility = useTransform(groupsO, v => (v < 0.01 ? "hidden" : "visible"));
  const panelVisibility = useTransform(panelO, v => (v < 0.01 ? "hidden" : "visible"));
  const markingVisibility = useTransform(markingO, v => (v < 0.01 ? "hidden" : "visible"));
  const [typed, setTyped] = useState(() => typedAnswerLength(p.get()));
  const [marked, setMarked] = useState(() => p.get() >= 0.78);
  useMotionValueEvent(p, "change", v => {
    const n = typedAnswerLength(v);
    setTyped(prev => (prev === n ? prev : n));
    setMarked(prev => (v >= 0.78) === prev ? prev : v >= 0.78);
  });
  return <div className="relative flex w-full flex-1 items-center justify-center" aria-hidden="true">
    <motion.div style={{ opacity: papersO, scale: papersS, visibility: papersVisibility }} className="absolute aspect-[1/1.414] h-[min(62svh,600px)] max-w-[44vw]">
      <motion.div style={{ x: sheet2X }} className="absolute inset-0 rotate-[1.5deg]"><ExamSheet page={2} p={p} start={0.14} /></motion.div>
      <motion.div style={{ x: sheet1X }} className="absolute inset-0 -rotate-[1deg]"><ExamSheet page={1} p={p} start={0.02} /></motion.div>
    </motion.div>
    <motion.div style={{ opacity: groupsO, visibility: groupsVisibility }} className="absolute inset-x-0 top-[8%] flex justify-center gap-[1%]">
      {GROUPS.map(g => <div key={g} className="w-[23%] max-w-[210px] rounded-full border border-primary/30 bg-primary/10 py-1 text-center text-[8px] font-semibold text-primary sm:text-[10px]">{g}</div>)}
    </motion.div>
    {QUESTIONS.map((c, i) => <Chip key={c.q} p={p} c={c} i={i} />)}
    <motion.div style={{ opacity: panelO, y: panelY, visibility: panelVisibility }} className="relative w-full max-w-xl space-y-3 rounded-3xl border border-border/60 bg-card p-4 shadow-2xl sm:p-5">
      <div className="flex items-center justify-between text-[11px] font-semibold"><span className="text-primary">Mathematics · Quadratics</span><span className="text-muted-foreground">0580/42 · Q1(a)</span></div>
      <PracticeScenario>{"A rectangle has length x cm and width (x − 5) cm. Its area is 14 cm²."}</PracticeScenario>
      <PracticePartCard part={DEMO_PART} answer={DEMO_ANSWER.slice(0, typed)} onAnswerChange={() => {}} disabled readOnly result={marked ? DEMO_RESULT : undefined} />
      <motion.div style={{ opacity: markingO, visibility: markingVisibility }} className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground" role="status">
          The AI examiner is marking your working…
          <div className="mt-2 h-1.5 animate-pulse rounded-full bg-primary/30" />
          <div className="mt-1.5 h-1.5 w-2/3 animate-pulse rounded-full bg-primary/20" />
      </motion.div>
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
