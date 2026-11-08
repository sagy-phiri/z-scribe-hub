import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import type { MotionValue } from "framer-motion";

// Story timing (scroll progress 0..1). Act 1 lives here; Acts 2-3 are crisp HTML overlays.
const STAPLE_END = 0.07;
const FAN_START = 0.04;
const FAN_END = 0.22;
const FOCUS_START = 0.25;
const FOCUS_END = 0.33;
const SHEET_W = 2.1;
const SHEET_H = 2.97;

const SHEETS = [
  { q: "1(a)", tag: "Topic 2.4 · Quadratics", lines: ["A rectangle has length x cm and", "width (x − 5) cm. Its area is 14 cm².", "Show that x² − 5x − 14 = 0", "and find the length."], marks: "[4]", to: [-1.55, 0.75, 0.6], rot: [0.05, 0.28, -0.08] },
  { q: "2(b)", tag: "Topic 4.6 · Circle Theorems", lines: ["A, B and C lie on a circle,", "centre O. Angle ABC = 52°.", "Find angle AOC.", "Give a reason for your answer."], marks: "[2]", to: [1.6, 0.85, -0.4], rot: [0.04, -0.3, 0.07] },
  { q: "3(c)", tag: "Topic 9 · Probability", lines: ["A bag contains 5 red and 3 blue", "counters. Two are taken without", "replacement. Find the probability", "that both are red."], marks: "[3]", to: [-1.25, -1.05, -1.3], rot: [-0.06, 0.22, 0.05] },
  { q: "4(a)", tag: "Topic 6 · Trigonometry", lines: ["In triangle PQR, angle Q = 90°,", "PR = 12 cm and angle P = 35°.", "Calculate QR.", ""], marks: "[2]", to: [1.35, -0.95, 0.2], rot: [-0.04, -0.22, -0.06] },
] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
const ease = (t: number) => t * t * (3 - 2 * t);

function paperCanvas(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const w = 1024, h = 1448;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Paper texture is unavailable");
  c.fillStyle = "#fafaf7"; c.fillRect(0, 0, w, h);
  // Fibre grain: fine noise plus faint long strands.
  const img = c.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 4;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
  c.strokeStyle = "rgba(120,110,90,0.05)"; c.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); c.stroke();
  }
  c.fillStyle = "#16181d";
  draw(c, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function coverTexture() {
  return paperCanvas((c, w) => {
    const right = w - 76;
    c.font = "30px Arial, sans-serif"; c.fillText("Cambridge-style examination", 76, 94);
    c.font = "bold 66px Georgia, serif"; c.fillText("Cambridge IGCSE™", 76, 176);
    c.strokeStyle = "#303030"; c.lineWidth = 1.5;
    c.strokeRect(76, 226, w - 152, 192);
    c.font = "20px Arial, sans-serif";
    c.fillText("Please write clearly in black or dark blue ink.", 96, 256);
    c.font = "bold 22px Arial, sans-serif";
    c.fillText("Centre number", 96, 307); c.fillText("Candidate number", 520, 307);
    for (let i = 0; i < 5; i++) c.strokeRect(282 + i * 37, 279, 37, 38);
    for (let i = 0; i < 4; i++) c.strokeRect(746 + i * 37, 279, 37, 38);
    c.fillText("Candidate name", 96, 373);
    c.beginPath(); c.moveTo(290, 380); c.lineTo(right - 20, 380); c.stroke();
    c.font = "bold 34px Arial, sans-serif"; c.fillText("MATHEMATICS", 76, 493);
    c.textAlign = "right"; c.fillText("0580/42", right, 493); c.textAlign = "left";
    c.font = "28px Arial, sans-serif"; c.fillText("Paper 4 Extended", 76, 542);
    c.textAlign = "right"; c.fillText("2 hours", right, 542); c.textAlign = "left";
    c.font = "22px Arial, sans-serif"; c.fillText("You must answer on the question paper.", 76, 596);
    c.fillText("You will need: a calculator, ruler and protractor.", 76, 630);
    c.fillRect(76, 661, w - 152, 2);
    c.font = "bold 24px Arial, sans-serif"; c.fillText("INSTRUCTIONS", 76, 719);
    c.font = "23px Arial, sans-serif";
    ["• Answer all questions.", "• Use a black or dark blue pen. Use a pencil for diagrams.", "• Write your answer to each question in the space provided.", "• Show all necessary working clearly.", "• Do not write on any bar codes."].forEach((t, i) => c.fillText(t, 76, 763 + i * 37));
    c.font = "bold 24px Arial, sans-serif"; c.fillText("INFORMATION", 76, 1012);
    c.font = "23px Arial, sans-serif";
    ["• The number of marks for each question or part question is", "   shown in brackets [ ].", "• Give non-exact numerical answers to 3 significant figures", "   unless a different degree of accuracy is specified."].forEach((t, i) => c.fillText(t, 76, 1056 + i * 37));
    c.fillRect(76, 1280, w - 152, 1);
    c.font = "18px Arial, sans-serif";
    c.fillText("Z-SCRIBE · ILLUSTRATIVE EXTRACT · NOT AN OFFICIAL PAPER", 76, 1315);
    c.font = "20px Arial, sans-serif"; c.fillText("0580/42", 76, 1380);
    c.textAlign = "right"; c.fillText("[Turn over", right, 1380);
  });
}

function sheetTexture(s: typeof SHEETS[number]) {
  return paperCanvas((c, w) => {
    c.font = "26px Helvetica, Arial, sans-serif"; c.fillStyle = "#555"; c.fillText("0580/42", 80, 90);
    c.textAlign = "right"; c.fillText(`Q${s.q}`, w - 80, 90); c.textAlign = "left";
    c.fillStyle = "#c9c4b6"; c.fillRect(80, 110, w - 160, 2);
    c.fillStyle = "#16181d"; c.font = "bold 46px Georgia, serif"; c.fillText(s.q, 80, 220);
    c.font = "32px Arial, sans-serif"; s.lines.forEach((t, i) => c.fillText(t, 128, 300 + i * 52));
    c.font = "bold 34px Georgia, serif"; c.textAlign = "right"; c.fillText(s.marks, w - 80, 580); c.textAlign = "left";
    // Real exam-paper furniture: dotted answer lines, answer box, margin warning, page footer.
    c.fillStyle = "#16181d"; c.font = "30px Georgia, serif";
    c.strokeStyle = "#777"; c.lineWidth = 1; c.setLineDash([2, 7]);
    for (let y = 700; y < 1100; y += 72) { c.beginPath(); c.moveTo(128, y); c.lineTo(w - 100, y); c.stroke(); }
    c.setLineDash([]);
    c.font = "32px Georgia, serif"; c.textAlign = "right";
    c.fillText(`Answer ................................ ${s.q === "1(a)" || s.q === "4(a)" ? "cm" : s.q === "2(b)" ? "°" : ""}`, w - 100, 1180); c.textAlign = "left";
    c.save(); c.translate(w - 30, 760); c.rotate(Math.PI / 2); c.font = "18px Helvetica, Arial, sans-serif"; c.fillStyle = "#777";
    c.fillText("DO NOT WRITE IN THIS MARGIN", 0, 0); c.restore();
    c.fillStyle = "#16181d"; c.font = "22px Helvetica, Arial, sans-serif";
    c.fillText("Z-SCRIBE · ILLUSTRATIVE", 80, 1280); c.textAlign = "center"; c.fillText("0580/42", w / 2, 1280);
    c.textAlign = "right"; c.font = "bold 26px Helvetica, Arial, sans-serif"; c.fillText("[Turn over", w - 80, 1280); c.textAlign = "left";
    for (let i = 0; i < 34; i++) c.fillRect(80 + i * 9 + (i % 3) * 2, 40, i % 2 ? 3 : 5, 26);
    // Syllabus tag printed as a crisp HUD chip along the top of the sheet.
    c.fillStyle = "rgba(16,185,129,0.12)"; c.strokeStyle = "rgba(5,150,105,0.8)"; c.lineWidth = 3;
    c.beginPath(); c.roundRect(80, 1330, 620, 70, 8); c.fill(); c.stroke();
    c.fillStyle = "#047857"; c.font = "bold 30px Helvetica, Arial, sans-serif"; c.fillText(s.tag, 115, 1376);
  });
}

// Fine tessellation gives each sheet a slight natural bow and lifted corners,
// rather than the thickness and rigid silhouette of a plastic card.
function sheetGeometry() {
  const geometry = new THREE.PlaneGeometry(SHEET_W, SHEET_H, 32, 40);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) / (SHEET_W / 2);
    const y = positions.getY(i) / (SHEET_H / 2);
    const curl = 0.025 * x * x + 0.035 * Math.pow(Math.abs(y), 6) + 0.012 * x * y;
    positions.setZ(i, curl);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function Sheets({ p }: { p: MotionValue<number> }) {
  const textures = useMemo(() => SHEETS.map(sheetTexture), []);
  const cover = useMemo(coverTexture, []);
  const geometry = useMemo(sheetGeometry, []);
  const back = useMemo(() => paperCanvas(() => {}), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const coverRef = useRef<THREE.Group>(null);
  const stapleRef = useRef<THREE.Mesh>(null);
  const { camera, size } = useThree();
  const narrow = size.width < 640;

  useEffect(() => () => { textures.forEach(t => t.dispose()); cover.dispose(); back.dispose(); geometry.dispose(); }, [textures, cover, back, geometry]);

  useFrame(() => {
    const v = p.get();
    const fan = ease(range(v, FAN_START, FAN_END));
    const focus = ease(range(v, FOCUS_START, FOCUS_END));
    const spread = narrow ? 0.7 : 1.3;
    // Isometric resting pose for the closed booklet.
    const restRot = new THREE.Euler(-1.05, 0, 0.55);
    refs.current.forEach((g, i) => {
      if (!g) return;
      const s = SHEETS[i];
      const tx = s.to[0] * spread, ty = s.to[1] * (narrow ? 1.15 : 1), tz = s.to[2];
      const isHero = i === 0;
      let x = THREE.MathUtils.lerp(i * 0.003, tx, fan), y = THREE.MathUtils.lerp(0.03, ty, fan), z = THREE.MathUtils.lerp(-i * 0.008, tz, fan);
      let rx = THREE.MathUtils.lerp(restRot.x, s.rot[0], fan), ry = THREE.MathUtils.lerp(0, s.rot[1], fan), rz = THREE.MathUtils.lerp(restRot.z, s.rot[2], fan);
      if (isHero) { x = THREE.MathUtils.lerp(x, 0, focus); y = THREE.MathUtils.lerp(y, 0.1, focus); z = THREE.MathUtils.lerp(z, 2.2, focus); rx *= 1 - focus; ry *= 1 - focus; rz *= 1 - focus; }
      else { z -= focus * 2.5; }
      // Gentle idle float once separated.
      const t = performance.now() / 1000;
      y += Math.sin(t * 0.9 + i) * 0.03 * fan * (1 - focus);
      g.position.set(x, y, z); g.rotation.set(rx, ry, rz);
      const m = mats.current[i];
      if (m) { const far = !isHero ? focus : 0; m.color.setScalar(1 - far * 0.55); }
    });
    if (coverRef.current) {
      const open = ease(range(v, STAPLE_END - 0.02, FAN_START + 0.08));
      coverRef.current.position.set(-0.4 * open, -0.27 + open * 0.6, 0.02 - open * 1.4);
      coverRef.current.rotation.set(-1.05 + open * 0.9, -open * 0.9, 0.55 * (1 - open));
      coverRef.current.visible = open < 0.98;
      coverRef.current.scale.setScalar(1 - open * 0.15);
    }
    if (stapleRef.current) {
      const s = ease(range(v, 0.0, STAPLE_END));
      stapleRef.current.position.set(-0.55 - s * 0.4, SHEET_H / 2 - 0.18 + s * 0.6, 0.03 + s * 0.5);
      stapleRef.current.rotation.set(0, 0, -s * 1.2);
      stapleRef.current.visible = s < 0.99;
    }
    // Camera push-in towards Question 1(a).
    camera.position.set(0, THREE.MathUtils.lerp(1.4, 0.35, focus), THREE.MathUtils.lerp(narrow ? 13 : 10, narrow ? 8 : 6.6, focus));
    camera.lookAt(0, THREE.MathUtils.lerp(-0.1, 0.1, focus), 0);
  });

  return <group>
    {SHEETS.map((s, i) => <group key={s.q} ref={el => (refs.current[i] = el)}>
      <mesh geometry={geometry} position={[0, 0, -0.001]}>
        <meshStandardMaterial map={back} side={THREE.BackSide} roughness={0.96} />
      </mesh>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial ref={el => (mats.current[i] = el)} map={textures[i]} roughness={0.96} metalness={0} />
      </mesh>
    </group>)}
    <group ref={coverRef}>
      <group position={[0, 0.3, 0.03]}>
        <mesh geometry={geometry} position={[0, 0, -0.001]}><meshStandardMaterial map={back} side={THREE.BackSide} roughness={0.96} /></mesh>
        <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial map={cover} roughness={0.96} /></mesh>
        <mesh ref={stapleRef}><capsuleGeometry args={[0.006, 0.16, 4, 8]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.25} /></mesh>
      </group>
    </group>
  </group>;
}

export default function PaperStory3D({ p }: { p: MotionValue<number> }) {
  const wrap = useRef<HTMLDivElement>(null);
  return <div ref={wrap} className="absolute inset-0" data-story-webgl>
    <Canvas
      dpr={[1, 1.75]}
      camera={{ fov: 32, position: [0, 1.4, 10] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.NeutralToneMapping; requestAnimationFrame(() => wrap.current?.setAttribute("data-scene-ready", "true")); }}
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[3.5, 5, 4]} intensity={1.5} />
      <directionalLight position={[-4, 2, -2]} intensity={0.4} color="#9fd8ff" />
      <Environment resolution={64}>
        <Lightformer intensity={2} position={[0, 5, 2]} scale={[10, 10, 1]} />
        <Lightformer intensity={0.8} color="#7dd3fc" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
      </Environment>
      <Sheets p={p} />
      <ContactShadows position={[0, -2.9, 0]} opacity={0.4} scale={8} blur={2.6} far={4} resolution={512} color="#000000" />
    </Canvas>
  </div>;
}
