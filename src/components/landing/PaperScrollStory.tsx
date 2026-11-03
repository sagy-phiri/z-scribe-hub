import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, useReducedMotion, MotionValue } from "framer-motion";
import { Upload, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const CARDS = [
  { q: "1(a)", topic: "Quadratics", text: "Solve x² − 5x − 14 = 0.", x: -48, y: -105, r: -6 },
  { q: "2(b)", topic: "Circle theorems", text: "Calculate the angle at the centre.", x: 48, y: -65, r: 5 },
  { q: "3(c)", topic: "Probability", text: "Find the probability of two red counters.", x: -46, y: 85, r: 4 },
  { q: "4(a)", topic: "Trigonometry", text: "Calculate the length of the opposite side.", x: 46, y: 130, r: -4 },
];
const STEPS = [
  { line: "x² − 5x − 14 = 0", badge: "M1", ok: true, note: "Correct equation" },
  { line: "(x − 7)(x + 2) = 0", badge: "M1", ok: true, note: "Valid factorisation" },
  { line: "x = 7 or x = −2", badge: "A1", ok: true, note: "Both roots correct" },
  { line: "Length = 7", badge: "A1", ok: false, note: "Include units: cm" },
];
const WEAK = [
  { name: "Quadratics", v: 92 },
  { name: "Trigonometry", v: 61 },
  { name: "Probability", v: 48 },
];

function Step({ p, i, s }: { p: MotionValue<number>; i: number; s: (typeof STEPS)[number] }) {
  const start = 0.35 + i * 0.055;
  const opacity = useTransform(p, [start, start + 0.045], [0, 1]);
  const y = useTransform(p, [start, start + 0.045], [5, 0]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-dashed border-border/70 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <span className="font-serif text-base sm:text-lg">{s.line}</span>
      <motion.span style={{ opacity, y }} className={`flex min-w-14 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-semibold sm:order-3 ${s.ok ? "bg-accent/10 text-accent" : "bg-destructive/10 text-destructive"}`}>
        {s.ok ? <Check className="h-3.5 w-3.5" strokeWidth={1.75} /> : <X className="h-3.5 w-3.5" strokeWidth={1.75} />}{s.badge}
      </motion.span>
      <motion.span style={{ opacity, y }} className={`col-span-2 text-xs sm:order-2 sm:col-span-1 ${s.ok ? "text-muted-foreground" : "text-destructive"}`}>{s.note}</motion.span>
    </div>
  );
}

function Card({ p, c, i }: { p: MotionValue<number>; c: (typeof CARDS)[number]; i: number }) {
  const x = useTransform(p, [0.06, 0.2], ["0%", `${c.x}%`]);
  const y = useTransform(p, [0.06, 0.2], [i * 6, c.y]);
  const rotate = useTransform(p, [0.06, 0.2], [0, c.r]);
  const opacity = useTransform(p, [0.04, 0.1, 0.23, 0.31], [0, 1, 1, 0]);
  return (
    <motion.div style={{ x, y, rotate, opacity }} className="paper-story-surface pointer-events-none absolute w-[min(58vw,260px)] rounded-lg border border-border bg-card/95 p-4 text-card-foreground">
      <div className="mb-3 flex justify-between gap-2 border-b border-border pb-2 text-[10px] font-semibold"><span>0580 / 42</span><span className="text-muted-foreground">Q{c.q}</span></div>
      <p className="mb-3 min-h-10 font-serif text-sm leading-relaxed">{c.text}</p>
      <p className="text-xs font-medium text-accent">{c.topic}</p>
    </motion.div>
  );
}

export default function PaperScrollStory() {
  const ref = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 220, damping: 36, mass: 0.2 });
  const p = useTransform(smoothProgress, (v) => reducedMotion ? 1 : v);
  const paperRotX = useTransform(p, [0, 0.09], [0, 20]);
  const paperScale = useTransform(p, [0, 0.09], [1, 0.94]);
  const paperO = useTransform(p, [0.06, 0.13], [1, 0]);
  const markO = useTransform(p, [0.26, 0.33, 0.61, 0.7], [0, 1, 1, 0]);
  const markScale = useTransform(p, [0.26, 0.33, 0.61, 0.7], [0.92, 1, 1, 0.6]);
  const markY = useTransform(p, [0.61, 0.7], [0, -24]);
  const ink = useTransform(p, [0.35, 0.56], [0, 1]);
  const dashO = useTransform(p, [0.64, 0.73], [0, 1]);
  const dashScale = useTransform(p, [0.64, 0.75], [0.92, 1]);
  const dashY = useTransform(p, [0.87, 1], ["0svh", "15svh"]);
  const bar = useTransform(p, [0.73, 0.87], [68, 84]);
  const barW = useTransform(bar, (v) => `${v}%`);
  const barTxt = useTransform(bar, (v) => `${Math.round(v)}%`);
  const ctaO = useTransform(p, [0.82, 0.89], [0, 1]);
  const ctaY = useTransform(p, [0.82, 0.89], [8, 0]);
  const ctaVisibility = useTransform(p, (v) => v >= 0.82 ? "visible" : "hidden");
  const act = useTransform(p, (v) => v < 0.27 ? "01 · The paper, deconstructed" : v < 0.65 ? "02 · The examiner's pen" : "03 · Mastery, updated");

  return (
    <section ref={ref} aria-label="How Z-Scribe turns a past paper into mastery" className={`relative mt-12 bg-background text-foreground ${reducedMotion ? "h-auto" : "h-[220svh]"}`}>
      <div className={`${reducedMotion ? "relative min-h-[580px]" : "sticky top-0 h-[100svh]"} flex flex-col items-center justify-center overflow-clip px-4`}>
        <motion.p className="absolute top-6 z-10 text-center text-xs font-semibold uppercase text-accent sm:top-8">{act}</motion.p>
        <p className="absolute bottom-5 z-10 text-center text-[11px] text-muted-foreground">Illustrative paper, marking & progress · not an official Cambridge paper</p>
        <div className="relative flex h-full min-h-[460px] w-full max-w-5xl items-center justify-center pb-8 pt-12 [perspective:1200px]">
          <motion.div style={{ rotateX: paperRotX, scale: paperScale, opacity: paperO }} className="paper-story-surface pointer-events-none absolute w-[min(88vw,380px)] rounded-lg border border-border bg-card/95 p-5 text-card-foreground sm:p-7">
            <div className="border-b-2 border-foreground/70 pb-3">
              <p className="font-serif text-lg font-semibold">Cambridge IGCSE™</p>
              <div className="mt-3 flex justify-between gap-2 text-xs font-semibold"><span>MATHEMATICS</span><span>0580/42</span></div>
              <p className="mt-1 text-xs">Paper 4 (Extended)</p>
              <p className="mt-2 text-right text-xs">2 hours 30 minutes</p>
            </div>
            <p className="mt-4 text-[10px] font-semibold uppercase">Answer all questions.</p>
            <div className="mt-4 space-y-5 font-serif text-sm leading-relaxed">
              <p><b>1 (a)</b> A rectangle has length x cm and width (x − 5) cm. Its area is 14 cm².</p>
              <p>Show that x² − 5x − 14 = 0, and find the length of the rectangle.</p>
              <p className="text-right font-sans text-xs">[4]</p>
              <div className="space-y-4" aria-hidden="true"><div className="border-b border-dashed border-border" /><div className="border-b border-dashed border-border" /></div>
            </div>
            <div className="mt-6 flex justify-between border-t border-border pt-2 text-[10px] text-muted-foreground"><span>Z-Scribe · illustrative extract</span><span>1</span></div>
          </motion.div>
          {CARDS.map((c, i) => <Card key={c.q} p={p} c={c} i={i} />)}
          <motion.div style={{ opacity: markO, scale: markScale, y: markY }} className="paper-story-surface pointer-events-none absolute w-[min(92vw,580px)] rounded-lg border border-border bg-card/95 p-5 text-card-foreground sm:p-7">
            <div className="mb-3 flex items-start justify-between gap-3 border-b border-border pb-3 text-xs"><span className="font-semibold text-accent">1(a) · Quadratics</span><span className="shrink-0 text-muted-foreground">4 marks</span></div>
            <p className="mb-3 font-serif text-sm leading-relaxed">Find the length of the rectangle. Show your working.</p>
            <div className="relative pl-3">
              {STEPS.map((s, i) => <Step key={s.line} p={p} i={i} s={s} />)}
              <motion.div style={{ scaleY: ink }} className="absolute left-0 top-0 h-full w-0.5 origin-top rounded-full bg-destructive" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">Credit for method. Precise feedback.</span><span className="text-lg font-semibold text-accent">3 / 4</span></div>
          </motion.div>
          <motion.div style={{ opacity: dashO, scale: dashScale, y: reducedMotion ? 0 : dashY }} className="paper-story-surface absolute w-[min(92vw,520px)] rounded-lg border border-accent/40 bg-card/95 p-5 text-card-foreground sm:p-7">
            <p className="text-xs font-medium text-muted-foreground">Mathematics · example mastery</p>
            <div className="mt-3 flex items-end justify-between"><motion.span className="font-heading text-5xl font-bold text-accent">{barTxt}</motion.span><span className="pb-1 text-xs text-muted-foreground">from 68%</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted"><motion.div style={{ width: barW }} className="h-full rounded-full bg-accent" /></div>
            <p className="mb-3 mt-5 text-xs font-semibold">Focus next</p>
            {WEAK.map((w) => <div key={w.name} className="mb-3 grid grid-cols-[100px_minmax(0,1fr)_32px] items-center gap-3 text-xs"><span>{w.name}</span><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${w.v < 60 ? "bg-destructive" : "bg-accent"}`} style={{ width: `${w.v}%` }} /></div><span className="text-right text-muted-foreground">{w.v}%</span></div>)}
            <motion.div style={{ opacity: ctaO, y: ctaY, visibility: ctaVisibility }} className="mt-5"><Button className="w-full gap-2" size="lg" onClick={() => navigate("/auth")}><Upload className="h-4 w-4" strokeWidth={1.75} />Upload your first paper</Button></motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
