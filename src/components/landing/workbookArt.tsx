import type { Subject } from "@/data/subjects";

export interface WorkbookVisual {
  accent: string;
  scene: string;
  initials: string;
}

const visuals: Record<string, WorkbookVisual> = {
  Mathematics: { accent: "#5b9cf5", scene: "m", initials: "M" },
  Physics: { accent: "#818cf8", scene: "p", initials: "P" },
  Chemistry: { accent: "#2dd4bf", scene: "c", initials: "C" },
  Biology: { accent: "#34d399", scene: "b", initials: "B" },
  "LGCSE Physical Science (0181)": { accent: "#38bdf8", scene: "q", initials: "PS" },
  "English Language": { accent: "#fb7185", scene: "l", initials: "E" },
  Sesotho: { accent: "#fb923c", scene: "z", initials: "S" },
  "French (DELF)": { accent: "#a78bfa", scene: "f", initials: "F" },
  History: { accent: "#fbbf24", scene: "h", initials: "H" },
  Geography: { accent: "#22d3ee", scene: "g", initials: "G" },
  Accounting: { accent: "#4ade80", scene: "a", initials: "A" },
  Agriculture: { accent: "#a3e635", scene: "s", initials: "Ag" },
  "Food & Nutrition": { accent: "#f87171", scene: "n", initials: "F" },
  "Travel & Tourism": { accent: "#f472b6", scene: "t", initials: "T" },
  "LBSE (Life Skills)": { accent: "#c084fc", scene: "k", initials: "L" },
  "Development Studies": { accent: "#fcd34d", scene: "v", initials: "D" },
  Economics: { accent: "#6ee7b7", scene: "e", initials: "Ec" },
  "Business Studies": { accent: "#93c5fd", scene: "u", initials: "B" },
  ICT: { accent: "#5eead4", scene: "i", initials: "I" },
  "Design & Technology": { accent: "#fda4af", scene: "d", initials: "DT" },
  "Fashion & Textiles": { accent: "#fda4af", scene: "ft", initials: "FT" },
};

const BLB = '<circle class="t o pl" cx="100" cy="104" r="92" opacity=".16"/>';
const SPK =
  '<path class="y o tw" d="M30 44l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><path class="y o tw" style="animation-delay:.8s" d="M170 150l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z"/><circle class="w o tw" style="animation-delay:1.4s" cx="164" cy="34" r="3"/>';
const orb = (rotation: number, duration: number, radius: number) =>
  `<g transform="rotate(${rotation} 100 100)"><g transform="translate(0 65) scale(1 .35)"><g class="sp2" style="animation-duration:${duration}s"><circle cx="100" cy="100" r="${radius}" fill="none" stroke="#fff" stroke-width="5" opacity=".5"/><circle class="y" cx="${100 + radius}" cy="100" r="10"/></g></g></g>`;

const scenes: Record<string, (instance: number) => string> = {
  m: () =>
    BLB +
    '<path class="sw" opacity=".55" d="M30 162V40M30 162H176"/><path class="sw dw" stroke="#ffd84d" d="M34 132C56 62 82 62 102 112S146 162 174 72"/><text class="w o fl2" x="124" y="58" style="font:700 32px Space Grotesk,sans-serif">π</text><text class="w o fl2" style="animation-delay:1s;font:700 24px Space Grotesk,sans-serif" x="46" y="86">x²</text><text class="w o fl2" style="animation-delay:1.8s;font:700 24px Space Grotesk,sans-serif" x="138" y="152">∑</text>' +
    SPK,
  p: () => BLB + orb(0, 4, 78) + orb(60, 5.5, 78) + orb(120, 7, 78) + '<circle class="y o pl" cx="100" cy="100" r="15"/>' + SPK,
  c: () =>
    BLB +
    '<g class="swy" style="transform-box:view-box;transform-origin:100px 176px"><path class="w" d="M82 26h36v46l42 72a14 14 0 0 1-12 22H52a14 14 0 0 1-12-22l42-72z"/><path class="y" d="M62 124h76l22 38a14 14 0 0 1-12 10H52a14 14 0 0 1-12-10z"/></g><circle class="a ri" cx="90" cy="150" r="6"/><circle class="a ri" style="animation-delay:.8s" cx="114" cy="156" r="4"/><circle class="a ri" style="animation-delay:1.6s" cx="102" cy="158" r="5"/><circle class="t ri" style="animation-delay:.4s" cx="100" cy="20" r="8"/>' +
    SPK,
  b: () =>
    BLB +
    '<path class="sw dw" d="M100 180V72"/><g class="o ob gr"><path class="w" d="M100 124C58 128 42 96 46 72c42-2 60 24 54 52z"/></g><g class="o ob gr" style="animation-delay:.6s"><path class="t" d="M100 104C142 108 160 76 156 50c-42-2-60 24-56 54z"/></g><circle class="y o pl" cx="100" cy="60" r="12"/><circle class="t o pl" cx="154" cy="152" r="22"/><circle class="a o pl" style="animation-delay:.6s" cx="154" cy="152" r="8"/>' +
    SPK,
  l: () =>
    BLB +
    '<g class="o po"><path class="w" d="M30 40h110a12 12 0 0 1 12 12v50a12 12 0 0 1-12 12H80l-30 24v-24H30a12 12 0 0 1-12-12V52a12 12 0 0 1 12-12z"/><path class="sk" stroke-width="7" d="M42 66h82M42 86h54"/></g><g class="o po" style="animation-delay:1.4s"><path class="y" d="M80 118h92a12 12 0 0 1 12 12v32a12 12 0 0 1-12 12h-10v20l-26-20H80a12 12 0 0 1-12-12v-32a12 12 0 0 1 12-12z"/><circle class="a bn" cx="104" cy="146" r="6"/><circle class="a bn" style="animation-delay:.2s" cx="126" cy="146" r="6"/><circle class="a bn" style="animation-delay:.4s" cx="148" cy="146" r="6"/></g>' +
    SPK,
  q: (i) => scenes.c(i) + orb(-25, 5, 88),
  f: () =>
    BLB +
    '<path class="w o fl2" style="animation-delay:.4s" opacity=".85" d="M18 62a12 12 0 0 1 22-6a10 10 0 0 1 18 6z"/><path class="w" d="M100 22L112 84L136 178H108L100 140L92 178H64L88 84z"/><path class="sk" d="M92 76h16M82 112h36M74 150h52"/><path class="a" d="M82 178c0-24 36-24 36 0z"/><circle class="y o tw" cx="100" cy="28" r="4"/><circle class="y o tw" style="animation-delay:.5s" cx="95" cy="100" r="3"/><circle class="y o tw" style="animation-delay:1s" cx="105" cy="130" r="3"/>' +
    SPK,
  z: () =>
    BLB +
    '<g class="sp2" style="transform-box:view-box;transform-origin:152px 56px;animation-duration:12s"><circle class="y" cx="152" cy="56" r="20"/><path class="sw" stroke="#ffd84d" d="M152 22v-8M152 98v-8M118 56h-8M194 56h-8M128 32l-6-6M182 86l-6-6M176 32l6-6M122 86l6-6"/></g><path class="a" opacity=".45" d="M0 150L46 98L80 132L120 86L170 140L200 122V200H0z"/><path class="a" d="M0 178L42 132L82 166L132 120L200 172V200H0z"/><g class="o bn"><circle class="w" cx="70" cy="62" r="7"/><path class="w" d="M70 68L26 144h88z"/><path class="t" d="M20 144h100l-6 14H26z"/><path class="sk" d="M58 104h24M44 126h52"/></g>' +
    SPK,
  h: () =>
    BLB +
    '<path class="w" d="M56 24h88v16l-34 54v12l34 54v16H56v-16l34-54V94L56 40z"/><g class="o ob sd"><path class="y" d="M68 38h64l-32 50z"/></g><g class="o ob su"><path class="y" d="M62 164h76l-38-50z"/></g><path class="sw dr2" stroke="#ffd84d" d="M100 96v50"/><path class="a" d="M48 24h104v10H48zM48 166h104v10H48z"/>' +
    SPK,
  g: (i) =>
    BLB +
    `<clipPath id="gc${i}"><circle cx="100" cy="100" r="66"/></clipPath><circle class="w" cx="100" cy="100" r="66"/><g clip-path="url(#gc${i})"><g class="gl"><path class="t" d="M30 70c18-12 34 2 52-4s24-16 44-8l-6 22c-18-8-26 8-46 10s-30-8-42-2z"/><path class="t" d="M110 118c16-8 30-2 44 4l-4 24c-14 2-22-8-34-6z"/><path class="t" d="M36 130c10-6 20 0 28 6l-6 16c-12-2-18-8-22-22z"/></g></g><ellipse class="o mr" cx="100" cy="100" rx="66" ry="66" fill="none" stroke="var(--k)" stroke-width="3" opacity=".5"/><ellipse class="o mr" style="animation-delay:-1.2s" cx="100" cy="100" rx="66" ry="66" fill="none" stroke="var(--k)" stroke-width="3" opacity=".5"/><path class="sk" opacity=".5" d="M34 100h132"/><path class="a o bn" d="M152 30c-10 0-18 8-18 18 0 14 18 32 18 32s18-18 18-32c0-10-8-18-18-18z"/><circle class="w" cx="152" cy="48" r="6"/>` +
    SPK,
  a: () =>
    BLB +
    '<rect class="w o ob bar" x="32" y="110" width="30" height="62" rx="5"/><rect class="t o ob bar" style="animation-delay:.5s" x="82" y="80" width="30" height="92" rx="5"/><rect class="w o ob bar" style="animation-delay:1s" x="132" y="50" width="30" height="122" rx="5"/><path class="sw" stroke="#ffd84d" d="M34 96L84 66L112 78L160 36"/><g class="o cnf"><circle class="y" cx="48" cy="46" r="18"/><text x="48" y="53" text-anchor="middle" style="font:700 20px Space Grotesk,sans-serif;fill:var(--k)">M</text></g>' +
    SPK,
  s: () =>
    BLB +
    '<circle class="y o pl" cx="152" cy="46" r="18"/><path class="t dp" d="M54 30c5 10 8 15 0 20c-8-5-5-10 0-20z"/><path class="t dp" style="animation-delay:.6s" d="M84 20c5 10 8 15 0 20c-8-5-5-10 0-20z"/><path class="t dp" style="animation-delay:1.2s" d="M30 44c5 10 8 15 0 20c-8-5-5-10 0-20z"/><path class="sw dw" d="M100 176V100"/><g class="o ob gr"><path class="w" d="M100 126C58 132 40 98 44 72c44-2 64 26 56 54z"/></g><g class="o ob gr" style="animation-delay:.6s"><path class="t" d="M100 106C142 110 162 78 158 52c-44-2-64 26-58 54z"/></g><path class="a" d="M36 180q64-24 128 0z"/>' +
    SPK,
  n: () =>
    BLB +
    '<g class="o bn"><path class="w" d="M100 68C72 46 34 64 42 110c6 36 32 66 58 52 26 14 52-16 58-52 8-46-30-64-58-42z"/><path class="sk" d="M100 68c0-16 8-28 22-34"/></g><g class="swy" style="transform-box:view-box;transform-origin:100px 64px"><path class="a" d="M100 62C92 48 76 44 66 50c8 12 22 16 34 12z"/></g><g class="sp2" style="animation-duration:7s"><circle class="y" cx="182" cy="100" r="8"/></g>' +
    SPK,
  t: () =>
    BLB +
    '<path class="sw" stroke-dasharray="4 10" opacity=".7" d="M20 172C60 152 92 100 172 40"/><path class="w o fl2" opacity=".85" d="M120 150a14 14 0 0 1 26-4a11 11 0 0 1 20 8h-46z"/><g class="fy"><path class="w" d="M24 118L152 60l-46 92-24-32z"/><path class="t" d="M88 122l24 32 7-52z"/></g>' +
    SPK,
  k: () =>
    BLB +
    '<g class="o hb"><path class="w" d="M100 172C44 134 34 90 62 66c16-13 34-6 38 14 4-20 22-27 38-14 28 24 18 68-38 106z"/></g><g class="sp2" style="animation-duration:8s"><path class="y" d="M186 100l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/></g><g class="sp2" style="animation-duration:11s;animation-direction:reverse"><circle class="t" cx="30" cy="100" r="7"/></g>' +
    SPK,
  v: () =>
    BLB +
    '<g class="o bn"><circle class="w" cx="56" cy="92" r="14"/><path class="w" d="M34 150c0-22 10-34 22-34s22 12 22 34z"/></g><g class="o bn" style="animation-delay:.3s"><circle class="t" cx="100" cy="76" r="16"/><path class="t" d="M74 150c0-26 12-40 26-40s26 14 26 40z"/></g><g class="o bn" style="animation-delay:.6s"><circle class="w" cx="144" cy="92" r="14"/><path class="w" d="M122 150c0-22 10-34 22-34s22 12 22 34z"/></g><path class="sw dw" stroke="#ffd84d" d="M30 176L80 160L112 168L172 122M150 122h22v22"/>' +
    SPK,
  e: () =>
    BLB +
    '<path class="sw" opacity=".5" d="M34 32V166H176"/><path class="sw dw" d="M44 60L168 150"/><path class="sw dw" stroke="#ffd84d" style="animation-delay:.5s" d="M44 150L168 60"/><circle class="y o pl" cx="106" cy="105" r="10"/><g class="o cnf"><circle class="t" cx="150" cy="40" r="15"/><text x="150" y="46" text-anchor="middle" style="font:700 17px Space Grotesk,sans-serif;fill:var(--k)">M</text></g>' +
    SPK,
  u: () =>
    BLB +
    '<g class="o bn"><path class="sw" d="M78 84V68a8 8 0 0 1 8-8h28a8 8 0 0 1 8 8v16"/><rect class="w" x="38" y="84" width="124" height="80" rx="12"/><path class="t" d="M38 118h124v9H38z"/><rect class="a" x="92" y="112" width="16" height="22" rx="4"/></g><rect class="y o ob bar" x="142" y="30" width="10" height="30" rx="3"/><rect class="t o ob bar" style="animation-delay:.4s" x="158" y="22" width="10" height="38" rx="3"/>' +
    SPK,
  i: () =>
    BLB +
    '<rect class="w" x="40" y="48" width="120" height="84" rx="8"/><rect class="a" x="48" y="56" width="104" height="68" rx="4"/><path class="t" d="M30 138h140l-10 16H40z"/><path class="sw dw" stroke="#ffd84d" d="M58 76h40M58 92h60M58 108h28"/><rect class="y cur" x="92" y="102" width="8" height="12"/><text class="t o fl2" x="150" y="40" style="font:700 16px Space Grotesk,sans-serif">01</text><text class="w o fl2" style="animation-delay:1s;font:700 14px Space Grotesk,sans-serif" x="34" y="36">10</text>' +
    SPK,
  d: () =>
    BLB +
    '<g class="sp2" style="transform-box:view-box;transform-origin:78px 108px;animation-duration:8s"><circle class="w" cx="78" cy="108" r="34"/><circle cx="78" cy="108" r="40" fill="none" stroke="#fff" stroke-width="12" stroke-dasharray="14 12.5"/><circle class="a" cx="78" cy="108" r="12"/></g><g class="sp2" style="transform-box:view-box;transform-origin:142px 62px;animation-duration:5s;animation-direction:reverse"><circle class="t" cx="142" cy="62" r="20"/><circle cx="142" cy="62" r="24" fill="none" stroke="var(--l)" stroke-width="9" stroke-dasharray="9 7.1"/><circle class="a" cx="142" cy="62" r="7"/></g><path class="sk" stroke="#ffd84d" stroke-dasharray="6 8" d="M30 176h140"/>' +
    SPK,
  r: () =>
    BLB +
    '<g class="sp2" style="animation-duration:20s"><path class="sw" stroke="#ffd84d" opacity=".8" d="M100 18v16M100 166v16M18 100h16M166 100h16M42 42l11 11M147 147l11 11M158 42l-11 11M53 147l-11 11"/></g><path class="w" d="M30 118c24-12 48-12 70 4c22-16 46-16 70-4v44c-24-12-48-12-70 4c-22-16-46-16-70-4z"/><path class="sk" d="M100 122v44"/><path class="y o pl" d="M100 52l8 17 19 3-14 13 4 19-17-9-17 9 4-19-14-13 19-3z"/>' +
    SPK,
  ft: () =>
    BLB +
    '<path class="w" d="M56 58c0-18 16-32 44-32s44 14 44 32v112H56z"/><path class="t" d="M70 58c0-12 10-20 30-20s30 8 30 20v16H70z"/><path class="sk" d="M72 88h56M72 112h56M72 136h40"/><path class="sw dw" d="M154 40c-14 26-14 60 0 92"/><circle class="y o pl" cx="154" cy="142" r="10"/>' +
    SPK,
};

export const getWorkbookVisual = (subject: Subject): WorkbookVisual =>
  visuals[subject.name] ?? { accent: "#5b9cf5", scene: "m", initials: subject.name.slice(0, 2).toUpperCase() };

export const WorkbookArt = ({ scene, instance }: { scene: string; instance: number }) => (
  <svg
    viewBox="0 0 200 200"
    aria-hidden="true"
    focusable="false"
    dangerouslySetInnerHTML={{ __html: (scenes[scene] ?? scenes.m)(instance) }}
  />
);
