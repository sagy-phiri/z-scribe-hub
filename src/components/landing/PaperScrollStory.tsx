import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, useReducedMotion, useMotionValue, useMotionValueEvent, type MotionValue } from "framer-motion";
import { ArrowRight, Upload, ScanLine, Layers3, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import StudentText from "@/components/StudentText";
import { PracticePartCard, PracticeScenario, type PracticePart, type PracticePartResult } from "@/components/PracticePartCard";

const DEMO_PART: PracticePart = { id: "demo", part_label: "b)(i", order_index: 0, command_word: "Describe and explain", question_text: "Describe **and** explain the results shown in Table 1.1.", marks: 3, model_answer: null };
const DEMO_ANSWER = "As the surface area : volume ratio decreases, the time taken for the cube to become completely red increases.\nCube A (6:1) took 15.2 s but cube D (1.5:1) took 57.8 s.\nThis is because a smaller cube has a larger surface area compared to its volume, so the acid diffuses into the centre faster.";
const DEMO_RESULT: PracticePartResult = { awarded: 2, max: 3, status: "partial", matched: ["Smaller SA : volume ratio → longer time", "Uses data from Table 1.1 with units"], missing: ["Distance to the centre of the cube is greater in larger cubes"], modelAnswer: "As SA : volume decreases, time increases (A 15.2 s → D 57.8 s); larger cubes have less surface for diffusion per unit volume and a greater distance for the acid to travel to the centre.", mistakes: [], feedback: "Good trend and data. Mention the longer diffusion distance to the centre for full marks." };

const ACTS = [
  { icon: ScanLine, label: "01 / Upload & scan", title: "Upload any past paper.", text: "Z-Scribe reads every page and separates each question and sub-part." },
  { icon: Layers3, label: "02 / Classify", title: "Every question, sorted by subtopic.", text: "Each part is matched to its exact syllabus subtopic, so you practise what matters." },
  { icon: Sparkles, label: "03 / Answer & get marked", title: "Answer. Get marked by AI. Earn XP.", text: "Examiner-style marking credits your meaning, shows the model answer and rewards progress." },
];
const QUESTIONS = [
  { q: "1(a)", topic: "Movement into cells", text: "Name the movement that uses protein carriers.", col: 0 },
  { q: "1(b)(i)", topic: "Movement into cells", text: "Describe and explain the results in Table 1.1.", col: 0 },
  { q: "2(a)", topic: "Enzymes", text: "Explain the effect of temperature on the enzyme.", col: 1 },
  { q: "2(c)", topic: "Enzymes", text: "State the term for the enzyme's shape change.", col: 1 },
  { q: "3(a)", topic: "Gas exchange", text: "Identify structure X on Fig. 3.1.", col: 2 },
  { q: "3(b)(ii)", topic: "Gas exchange", text: "Suggest why the alveoli have thin walls.", col: 2 },
];
const GROUPS = ["Movement into cells", "Enzymes", "Gas exchange"];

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
      <p className="absolute left-[150px] top-[110px] text-[17px] font-bold">Cambridge IGCSE<sup className="text-[8px]">™</sup></p>
      <div className="absolute left-[60px] top-[170px] w-[475px] space-y-[6px] text-[8.5px]">
        {["CANDIDATE NAME", "CENTRE NUMBER", "CANDIDATE NUMBER"].map((l, i) => <div key={l} className="flex items-center gap-3"><span className="w-[92px]">{l}</span><span className={`h-[20px] border border-[hsl(var(--exam-ink))] ${i ? "w-[120px]" : "w-[360px]"}`} /></div>)}
      </div>
      <div className="absolute left-[150px] right-[60px] top-[268px]">
        <div className="flex justify-between text-[13px] font-bold"><span>BIOLOGY</span><span>0610/41</span></div>
        <div className="mt-[2px] flex justify-between text-[11px] font-bold"><span>Paper 4 Theory (Extended)</span><span>May/June 2026</span></div>
        <p className="mt-[2px] text-right text-[11px] font-bold">1 hour 15 minutes</p>
        <p className="mt-[18px]">You must answer on the question paper.</p>
        <p className="mt-[12px]">No additional materials are needed.</p>
        <p className="mt-[22px] font-bold">INSTRUCTIONS</p>
        <ul className="mt-[4px] space-y-[3px]">{["Answer all questions.", "Use a black or dark blue pen. You may use an HB pencil for any diagrams or graphs.", "Write your name, centre number and candidate number in the boxes at the top of the page.", "Write your answer to each question in the space provided.", "Do not use an erasable pen. Do not use correction fluid or tape.", "Do not write on any bar codes.", "You may use a calculator.", "You should show all your working and use appropriate units."].map(t => <li key={t} className="flex gap-[10px]"><span>●</span>{t}</li>)}</ul>
        <p className="mt-[18px] font-bold">INFORMATION</p>
        <ul className="mt-[4px] space-y-[3px]"><li className="flex gap-[10px]"><span>●</span>The total mark for this paper is 80.</li><li className="flex gap-[10px]"><span>●</span>The number of marks for each question or part question is shown in brackets [ ].</li></ul>
        <p className="mt-[60px] text-right text-[8.5px]">This document has <b>20</b> pages. Any blank pages are indicated.</p>
      </div>
      <div className="absolute bottom-[42px] left-[150px] right-[60px] text-[8px]"><p>DC (WW/CB) 357837/4</p><div className="flex justify-between"><span>© Cambridge University Press &amp; Assessment 2026</span><span className="text-[10px] font-bold">[Turn over</span></div></div>
    </> : <>
      <p className="absolute left-0 right-0 top-[38px] text-center text-[11px] font-bold">2</p>
      <div className="absolute left-[54px] right-[60px] top-[62px]">
        <p className="flex"><b className="w-[38px]">1</b>Substances travel across cell membranes.</p>
        <p className="mt-[12px] flex pl-[38px]"><b className="w-[30px]">(a)</b>State the name of the type of movement across membranes that uses protein carriers.</p>
        <AnswerLine mark={1} />
        <p className="mt-[20px] flex pl-[38px]"><b className="w-[30px] shrink-0">(b)</b>A student investigated the effect of surface area to volume ratio on the time taken for hydrochloric acid to move through cubes of agar jelly.</p>
        <div className="space-y-[9px] pl-[68px] pt-[9px]">
          <p>The student used four differently sized cubes of agar jelly, <b>A</b>, <b>B</b>, <b>C</b> and <b>D</b>.</p>
          <p>The cubes contained universal indicator that changed colour from green to red at low pH values.</p>
          <p>The cubes were immersed in hydrochloric acid.</p>
          <p>The student recorded the time taken for each cube to become completely red.</p>
          <p>Table 1.1 shows the results.</p>
        </div>
        <p className="mt-[12px] text-center font-bold">Table 1.1</p>
        <table className="mx-auto mt-[8px] w-[400px] border-collapse text-center [&_td]:border [&_td]:border-[hsl(var(--exam-ink))] [&_td]:py-[3px] [&_th]:border [&_th]:border-[hsl(var(--exam-ink))] [&_th]:px-2 [&_th]:py-[3px]">
          <thead><tr><th className="font-bold">cube</th><th className="font-bold">surface area : volume ratio</th><th className="font-bold">time taken for the cube to become completely red / s</th></tr></thead>
          <tbody>{[["A", "6 : 1", "15.2"], ["B", "3 : 1", "28.5"], ["C", "2 : 1", "43.0"], ["D", "1.5 : 1", "57.8"]].map(r => <tr key={r[0]}><td className="font-bold">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody>
        </table>
        <p className="mt-[16px] flex pl-[38px]"><b className="w-[30px]">(i)</b>Describe <b className="mx-1">and</b> explain the results shown in Table 1.1.</p>
        {[0, 1, 2, 3, 4, 5].map(i => <AnswerLine key={i} />)}<AnswerLine mark={3} />
      </div>
      <div className="absolute bottom-[42px] left-[60px] flex gap-[60px] text-[7.5px]"><span>© Cambridge University Press &amp; Assessment 2026</span><span>0610/41/M/J/26</span></div>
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
    <motion.div style={{ opacity: doneO }} className="absolute right-3 top-8 rounded-full bg-primary px-2 py-0.5 text-[9px] font-semibold text-primary-foreground">✓ {page === 1 ? "Paper detected · 0610/41" : "3 parts found"}</motion.div>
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
    <motion.div style={{ opacity: papersO, scale: papersS, visibility: vis(papersO) }} className="absolute aspect-[1/1.414] h-[min(62svh,600px)] max-w-[44vw]">
      <motion.div style={{ x: sheet2X }} className="absolute inset-0 rotate-[1.5deg]"><ExamSheet page={2} p={p} start={0.14} /></motion.div>
      <motion.div style={{ x: sheet1X }} className="absolute inset-0 -rotate-[1deg]"><ExamSheet page={1} p={p} start={0.02} /></motion.div>
    </motion.div>
    <motion.div style={{ opacity: groupsO, visibility: vis(groupsO) }} className="absolute inset-x-0 top-[8%] flex justify-center gap-[4%]">
      {GROUPS.map(g => <div key={g} className="w-[30%] max-w-[210px] rounded-full border border-primary/30 bg-primary/10 py-1 text-center text-[10px] font-semibold text-primary sm:text-xs">{g}</div>)}
    </motion.div>
    {QUESTIONS.map((c, i) => <Chip key={c.q} p={p} c={c} i={i} />)}
    <motion.div style={{ opacity: panelO, y: panelY, visibility: vis(panelO) }} className="relative w-full max-w-xl space-y-3 rounded-3xl border border-border/60 bg-card p-4 shadow-2xl sm:p-5">
      <div className="flex items-center justify-between text-[11px] font-semibold"><span className="text-primary">Biology · Movement into and out of cells</span><span className="text-muted-foreground">0610/41 · Q1</span></div>
      <PracticeScenario>{"A student investigated the effect of surface area to volume ratio on the time taken for hydrochloric acid to move through cubes of agar jelly. Cube A (6 : 1) took 15.2 s, B (3 : 1) 28.5 s, C (2 : 1) 43.0 s and D (1.5 : 1) 57.8 s."}</PracticeScenario>
      <PracticePartCard part={DEMO_PART} answer={DEMO_ANSWER.slice(0, typed)} onAnswerChange={() => {}} disabled readOnly result={marked ? DEMO_RESULT : undefined} />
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
