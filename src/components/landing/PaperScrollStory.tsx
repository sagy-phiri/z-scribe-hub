import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useScroll, useTransform, useSpring, MotionValue } from "framer-motion";
import { Upload, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const CARDS = [
  { q: "1(a)", code: "0580/42", topic: "2.4 Quadratics", x: -230, y: -150, r: -6 },
  { q: "2(b)", code: "0580/42", topic: "4.6 Circle theorems", x: 230, y: -120, r: 5 },
  { q: "3(c)", code: "0580/42", topic: "9.3 Probability", x: -210, y: 150, r: 4 },
  { q: "4(a)", code: "0580/42", topic: "6.2 Trigonometry", x: 220, y: 160, r: -4 },
];

const STEPS = [
  { line: "x² − 5x − 14 = 0", badge: "M1", ok: true, note: "Correct equation formed" },
  { line: "(x − 7)(x + 2) = 0", badge: "M1", ok: true, note: "Valid factorisation" },
  { line: "x = 7 or x = −2", badge: "A1", ok: true, note: "Both roots correct" },
  { line: "Length = 7", badge: "A1", ok: false, note: "Units missing (cm)" },
];

const WEAK = [
  { name: "Quadratics", v: 92 },
  { name: "Trigonometry", v: 61 },
  { name: "Probability", v: 48 },
];

function Step({ p, i, s }: { p: MotionValue<number>; i: number; s: (typeof STEPS)[number] }) {
  const start = 0.4 + i * 0.05;
  const o = useTransform(p, [start, start + 0.04], [0.25, 1]);
  const sc = useTransform(p, [start, start + 0.04], [0.6, 1]);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-dashed border-border py-2">
      <motion.span style={{ opacity: o }} className="font-mono text-sm md:text-base">{s.line}</motion.span>
      <motion.div style={{ opacity: o, scale: sc }} className="flex items-center gap-2">
        <span className="hidden text-[11px] text-muted-foreground sm:inline">{s.note}</span>
        <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${s.ok ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive"}`}>
          {s.ok ? <Check className="h-3 w-3" strokeWidth={2.5} /> : <X className="h-3 w-3" strokeWidth={2.5} />}{s.badge}
        </span>
      </motion.div>
    </div>
  );
}

function Card({ p, c, i }: { p: MotionValue<number>; c: (typeof CARDS)[number]; i: number }) {
  const x = useTransform(p, [0.08, 0.26], [0, c.x]);
  const y = useTransform(p, [0.08, 0.26], [i * 6, c.y]);
  const rot = useTransform(p, [0.08, 0.26], [0, c.r]);
  const o = useTransform(p, [0.06, 0.12, 0.3, 0.36], [0, 1, 1, i === 0 ? 1 : 0]);
  return (
    <motion.div style={{ x, y, rotate: rot, opacity: o }}
      className="absolute w-44 rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-2xl md:w-56">
      <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide">
        <span className="text-primary">Cambridge {c.code}</span><span className="text-muted-foreground">Q{c.q}</span>
      </div>
      <div className="mb-2 h-1.5 w-full rounded bg-muted" /><div className="mb-3 h-1.5 w-2/3 rounded bg-muted" />
      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Topic {c.topic}</span>
    </motion.div>
  );
}

export default function PaperScrollStory() {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.3 });

  // Act 1 paper
  const paperRotX = useTransform(p, [0, 0.1], [0, 28]);
  const paperScale = useTransform(p, [0, 0.1], [1, 0.9]);
  const paperO = useTransform(p, [0.08, 0.14], [1, 0]);
  // Act 2
  const markO = useTransform(p, [0.32, 0.38, 0.66, 0.72], [0, 1, 1, 0]);
  const markScale = useTransform(p, [0.32, 0.38, 0.66, 0.74], [0.85, 1, 1, 0.35]);
  const markY = useTransform(p, [0.66, 0.74], [0, -60]);
  const ink = useTransform(p, [0.4, 0.62], ["0%", "100%"]);
  // Act 3
  const dashO = useTransform(p, [0.7, 0.76], [0, 1]);
  const dashScale = useTransform(p, [0.7, 0.78], [0.9, 1]);
  const bar = useTransform(p, [0.78, 0.9], [68, 84]);
  const barW = useTransform(bar, (v) => `${v}%`);
  const barTxt = useTransform(bar, (v) => `${Math.round(v)}%`);
  const ctaO = useTransform(p, [0.9, 0.96], [0, 1]);
  const ctaY = useTransform(p, [0.9, 0.96], [20, 0]);
  const act = useTransform(p, (v) => (v < 0.32 ? "01 · The paper, deconstructed" : v < 0.7 ? "02 · The examiner's pen" : "03 · Mastery, updated"));

  return (
    <section ref={ref} aria-label="How Z-Scribe turns a past paper into mastery" className="relative h-[420vh] bg-foreground text-background">
      <div className="sticky top-0 flex h-[100svh] flex-col items-center justify-center overflow-hidden px-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.25),transparent_60%)]" />
        <motion.p className="absolute top-8 z-10 text-xs font-semibold uppercase tracking-[0.25em] text-primary">{act}</motion.p>
        <p className="absolute bottom-6 z-10 text-[10px] text-background/50">Illustration of the PaperPractice flow</p>

        <div className="relative flex h-[70svh] w-full max-w-5xl items-center justify-center [perspective:1200px]">
          {/* Act 1 */}
          <motion.div style={{ rotateX: paperRotX, scale: paperScale, opacity: paperO }}
            className="absolute w-[min(88vw,380px)] rounded-xl bg-card p-6 text-card-foreground shadow-2xl">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Cambridge IGCSE · 0580/42</p>
            <p className="mb-4 font-heading text-lg font-bold">Mathematics Paper 4 (Extended)</p>
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="mb-2 h-1.5 rounded bg-muted" style={{ width: `${60 + ((i * 17) % 40)}%` }} />
            ))}
          </motion.div>
          {CARDS.map((c, i) => <Card key={c.q} p={p} c={c} i={i} />)}

          {/* Act 2 */}
          <motion.div style={{ opacity: markO, scale: markScale, y: markY }}
            className="absolute w-[min(92vw,560px)] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-primary">Q1(a) · Topic 2.4 Quadratics</span>
              <span className="text-muted-foreground">[4 marks]</span>
            </div>
            <div className="relative">
              {STEPS.map((s, i) => <Step key={i} p={p} i={i} s={s} />)}
              <motion.div style={{ height: ink }} className="absolute -left-2 top-0 w-0.5 rounded bg-destructive" />
            </div>
            <p className="mt-3 text-right text-sm font-bold">3 / 4</p>
          </motion.div>

          {/* Act 3 */}
          <motion.div style={{ opacity: dashO, scale: dashScale }}
            className="absolute w-[min(92vw,520px)] rounded-3xl border border-primary/40 bg-card p-6 text-card-foreground shadow-[0_0_80px_-10px_hsl(var(--primary)/0.6)]">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Mathematics syllabus mastery</p>
            <div className="mt-2 flex items-end justify-between">
              <motion.span className="font-heading text-5xl font-bold text-primary">{barTxt}</motion.span>
              <span className="text-xs text-muted-foreground">from 68%</span>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted">
              <motion.div style={{ width: barW }} className="h-full rounded-full bg-primary" />
            </div>
            <p className="mb-2 mt-5 text-xs font-semibold">Focus next</p>
            {WEAK.map((w) => (
              <div key={w.name} className="mb-2 flex items-center gap-3 text-sm">
                <span className="w-28 shrink-0">{w.name}</span>
                <div className="h-1.5 flex-1 rounded-full bg-muted"><div className={`h-full rounded-full ${w.v < 60 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${w.v}%` }} /></div>
                <span className="w-9 text-right text-xs text-muted-foreground">{w.v}%</span>
              </div>
            ))}
            <motion.div style={{ opacity: ctaO, y: ctaY }} className="mt-5">
              <Button className="w-full gap-2" size="lg" onClick={() => navigate("/auth")}>
                <Upload className="h-4 w-4" strokeWidth={1.75} /> Upload your first paper
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
