import { motion } from "framer-motion";
import DiagramImage from "@/components/DiagramImage";

export type DiagramSpec =
  | { type: "image"; title?: string; prompt: string }
  | { type: "cycle"; title?: string; steps: string[] }
  | { type: "labelled"; title?: string; centerLabel?: string; parts: { label: string; x: number; y: number }[] }
  | { type: "compare"; title?: string; items: { name: string; points: string[] }[] };

interface Props {
  spec: DiagramSpec;
}

const Cycle = ({ title, steps }: { title?: string; steps: string[] }) => {
  const n = steps.length;
  const cx = 160, cy = 160, r = 100;
  return (
    <div className="w-full">
      {title && <div className="text-center text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">{title}</div>}
      <svg viewBox="0 0 320 320" className="w-full max-w-[320px] mx-auto">
        <defs>
          <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L9,3 z" fill="hsl(var(--primary))" />
          </marker>
        </defs>
        {/* Looping arc */}
        <motion.circle
          cx={cx} cy={cy} r={r}
          fill="none" stroke="hsl(var(--primary))" strokeWidth="1.5" strokeDasharray="4 4"
          initial={{ rotate: 0 }}
          animate={{ rotate: 360 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
          opacity={0.3}
        />
        {steps.map((s, i) => {
          const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          return (
            <g key={i}>
              <motion.circle
                cx={x} cy={y} r={22}
                fill="hsl(var(--primary) / 0.15)"
                stroke="hsl(var(--primary))"
                strokeWidth="2"
                animate={{ r: [22, 26, 22] }}
                transition={{ duration: 2, repeat: Infinity, delay: i * (2 / n), ease: "easeInOut" }}
              />
              <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="hsl(var(--primary))">{i + 1}</text>
              <text x={x} y={y + 38} textAnchor="middle" fontSize="10" fill="hsl(var(--foreground))">{s}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const Labelled = ({ title, centerLabel, parts }: { title?: string; centerLabel?: string; parts: { label: string; x: number; y: number }[] }) => (
  <div className="w-full">
    {title && <div className="text-center text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">{title}</div>}
    <svg viewBox="0 0 320 240" className="w-full max-w-[400px] mx-auto">
      <motion.ellipse
        cx="160" cy="120" rx="90" ry="70"
        fill="hsl(var(--primary) / 0.1)" stroke="hsl(var(--primary))" strokeWidth="2"
        animate={{ scale: [1, 1.02, 1] }}
        style={{ transformOrigin: "160px 120px" }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      />
      {centerLabel && <text x="160" y="124" textAnchor="middle" fontSize="11" fontWeight="700" fill="hsl(var(--primary))">{centerLabel}</text>}
      {parts.map((p, i) => {
        const px = (p.x / 100) * 320;
        const py = (p.y / 100) * 240;
        return (
          <g key={i}>
            <motion.line
              x1="160" y1="120" x2={px} y2={py}
              stroke="hsl(var(--muted-foreground))" strokeWidth="1" strokeDasharray="3 3"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8, delay: i * 0.3 }}
            />
            <motion.circle
              cx={px} cy={py} r="4"
              fill="hsl(var(--primary))"
              animate={{ r: [4, 6, 4] }}
              transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.4, ease: "easeInOut" }}
            />
            <motion.text
              x={px} y={py - 8} textAnchor="middle" fontSize="10" fontWeight="600"
              fill="hsl(var(--foreground))"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: i * 0.3 + 0.4 }}
            >
              {p.label}
            </motion.text>
          </g>
        );
      })}
    </svg>
  </div>
);

const Compare = ({ title, items }: { title?: string; items: { name: string; points: string[] }[] }) => (
  <div className="w-full">
    {title && <div className="text-center text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">{title}</div>}
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: i * 0.15, type: "spring", stiffness: 220 }}
          className="rounded-xl border-2 border-primary/30 bg-primary/5 p-3"
        >
          <div className="text-sm font-bold text-primary mb-2 text-center">{it.name}</div>
          <ul className="space-y-1">
            {it.points.map((p, j) => (
              <motion.li
                key={j}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.15 + j * 0.08 }}
                className="text-[11px] text-foreground flex gap-1.5"
              >
                <span className="text-primary">•</span> {p}
              </motion.li>
            ))}
          </ul>
        </motion.div>
      ))}
    </div>
  </div>
);

const DiagramRenderer = ({ spec }: Props) => {
  if (!spec || !spec.type) return null;
  if (spec.type === "image") {
    return <DiagramImage prompt={spec.prompt} title={spec.title} />;
  }
  return (
    <div className="bg-card/80 backdrop-blur-xl rounded-2xl p-3 border border-border/50 my-2">
      {spec.type === "cycle" && <Cycle title={spec.title} steps={spec.steps} />}
      {spec.type === "labelled" && <Labelled title={spec.title} centerLabel={spec.centerLabel} parts={spec.parts} />}
      {spec.type === "compare" && <Compare title={spec.title} items={spec.items} />}
    </div>
  );
};

export const tryParseDiagram = (text: string): DiagramSpec | null => {
  try {
    const obj = JSON.parse(text);
    if (obj && (obj.type === "image" || obj.type === "cycle" || obj.type === "labelled" || obj.type === "compare")) {
      return obj as DiagramSpec;
    }
  } catch {}
  return null;
};

export default DiagramRenderer;
