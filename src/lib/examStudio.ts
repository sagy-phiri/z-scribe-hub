import { evaluate, simplify } from "mathjs";

export const EXAM_SYLLABI = {
  "0580": { name: "Cambridge IGCSE Mathematics (0580)", papers: [
    { id: "1", label: "Paper 1 · Core · Non-Calc", tier: "Core", calculator: "Not permitted" },
    { id: "2", label: "Paper 2 · Extended · Non-Calc", tier: "Extended", calculator: "Not permitted" },
    { id: "3", label: "Paper 3 · Core · Calc", tier: "Core", calculator: "Permitted" },
    { id: "4", label: "Paper 4 · Extended · Calc", tier: "Extended", calculator: "Permitted" },
  ] },
  "0178": { name: "LGCSE Mathematics (0178)", papers: [
    { id: "1", label: "Paper 1 · Core", tier: "Core", calculator: "Confirm against commissioned syllabus edition" },
    { id: "2", label: "Paper 2 · Extended", tier: "Extended", calculator: "Confirm against commissioned syllabus edition" },
  ] },
} as const;
export type SyllabusCode = keyof typeof EXAM_SYLLABI;
export const MATHS_DOMAINS = ["Number", "Algebra & Graphs", "Coordinate Geometry", "Geometry", "Mensuration", "Trigonometry", "Vectors & Transformations", "Probability", "Statistics"];
export const AO_TARGETS = { AO1: [40, 50], AO2: [50, 60] } as const;
export const MATHS_DIAGRAM_TYPES = [
  { value: "cartesian_grid", label: "Cartesian grid", structures: "perpendicular labelled x and y axes, specified scale, origin and exact supplied coordinates" },
  { value: "geometry_angles", label: "Geometry & angle theorems", structures: "specified shapes, parallel-line arrows, angle arcs and exact given lengths; not to scale unless specified" },
  { value: "trigonometry", label: "Trigonometry · bearings & triangles", structures: "specified triangle, north lines, clockwise bearing arcs and the given lengths and angles" },
  { value: "circle_theorems", label: "Circle theorems", structures: "circle, named centre, specified chords, tangents, radii and angle arcs" },
  { value: "cumulative_frequency", label: "Cumulative frequency curve", structures: "labelled axes, exact supplied class boundaries and cumulative frequencies, suitable scales" },
  { value: "tree_diagram", label: "Tree diagram", structures: "ordered branches, specified outcomes and supplied probabilities; no invented probability values" },
  { value: "venn_diagram", label: "Venn diagram", structures: "universal-set rectangle, named overlapping sets, specified region values" },
];

export type ExamCommission = {
  syllabus: SyllabusCode; paper: string; domain: string; outcome: string; edition: string;
  ao: "AO1" | "AO2"; ao1: number; marks: number; precision: "exact" | "3sf";
};
export type Verification = { solve: string; alternatives: string; boundary: string; reviewer: string; verdict: "pending" | "accepted" | "revise" };
export type QaEvidence = { left: string; right: string; radicand: string; raw: string; rounded: string; result: string };
export type ExamMetadata = { commission: ExamCommission; verification: Verification; qa: QaEvidence; originalSkill?: string; reviewedContent?: string };
export const DEFAULT_COMMISSION: ExamCommission = { syllabus: "0580", paper: "2", domain: "Algebra & Graphs", outcome: "", edition: "", ao: "AO2", ao1: 45, marks: 4, precision: "3sf" };
export const EMPTY_VERIFICATION: Verification = { solve: "", alternatives: "", boundary: "", reviewer: "", verdict: "pending" };
export const EMPTY_QA: QaEvidence = { left: "", right: "", radicand: "", raw: "", rounded: "", result: "Not run" };
const PREFIX = "ZSCRIBE_EXAM_PACKET_V1:";
export function readExamMetadata(skill?: string): ExamMetadata | null {
  if (!skill?.startsWith(PREFIX)) return null;
  try {
    const data = JSON.parse(skill.slice(PREFIX.length));
    if (!data.commission || !(data.commission.syllabus in EXAM_SYLLABI)) return null;
    return { ...data, verification: { ...EMPTY_VERIFICATION, ...data.verification }, qa: { ...EMPTY_QA, ...data.qa } };
  } catch { return null; }
}
export function encodeExamMetadata(data: ExamMetadata) { return PREFIX + JSON.stringify(data); }
export function getPaper(c: ExamCommission) { return EXAM_SYLLABI[c.syllabus].papers.find(p => p.id === c.paper); }
export function validAoSplit(ao1: number) { return ao1 >= 40 && ao1 <= 50 && 100 - ao1 >= 50 && 100 - ao1 <= 60; }

export function runMathQa(q: QaEvidence, precision: ExamCommission["precision"]): { name: string; status: "pass" | "fail" | "pending"; detail: string }[] {
  const check = (name: string, ready: boolean, fn: () => boolean, detail: string) => {
    if (!ready) return { name, status: "pending" as const, detail: "No evidence supplied" };
    try { return { name, status: fn() ? "pass" as const : "fail" as const, detail }; }
    catch { return { name, status: "pending" as const, detail: "Expression not supported; expert review required" }; }
  };
  const number = (input: string) => {
    // Numeric-only evaluation: no assignments, function definitions or arbitrary calls.
    if (input.length > 180 || !/^[\d\s.+*/^()eE-]+$/.test(input)) throw new Error("Unsupported numeric expression");
    const value = evaluate(input);
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Not a finite real number");
    return value;
  };
  return [
    check("Equation consistency", Boolean(q.left && q.right), () => {
      if (q.left.length + q.right.length > 300 || !/^[a-zA-Z\d\s.+*/^()-]+$/.test(q.left + q.right)) throw new Error("Unsupported expression");
      return simplify(`(${q.left})-(${q.right})`).toString() === "0";
    }, "Symbolic identity comparison (not a complete proof of domain validity)"),
    check("Non-negative radicand", Boolean(q.radicand), () => number(q.radicand) >= 0, "Numeric real-square-root boundary check"),
    check(precision === "exact" ? "Exact answer" : "3 significant figures", Boolean(q.raw && q.rounded), () => {
      const raw = number(q.raw), rounded = number(q.rounded);
      return precision === "exact" ? raw === rounded : Number(raw.toPrecision(3)) === rounded;
    }, precision === "exact" ? "Numeric equality; symbolic exact forms need expert review" : "Value agrees with rounding to 3 s.f.; trailing-zero notation needs expert review"),
  ];
}
export type PacketQuestion = { id: string; subject: string; topic: string; subtopic: string; question_stem?: string; question_text?: string; question_parts?: unknown[]; model_answer?: string; marking_points?: unknown[]; marks?: number; status?: string; generated_by_provider?: string; generated_by_model?: string; image_url?: string; visual_image_url?: string; updated_at?: string };
export function questionFingerprint(q: PacketQuestion) {
  return JSON.stringify([q.question_stem, q.question_text, q.question_parts, q.model_answer, q.marking_points, q.marks, q.image_url, q.visual_image_url]);
}
export function examinerPacket(q: PacketQuestion, m: ExamMetadata): string {
  const c = m.commission;
  const show = (v: unknown) => typeof v === "string" ? v : JSON.stringify(v, null, 2);
  return ["Z-SCRIBE • EXAMINER PACKET", "Question proposal — independently authored; not endorsed by Cambridge or ECoL.",
    `Record: ${q.id} | Status: ${q.status || "draft"} | Updated: ${q.updated_at || "not recorded"}`,
    "\n1. BLUEPRINT & COMMISSIONING", `${EXAM_SYLLABI[c.syllabus].name} | Edition: ${c.edition || "Unconfirmed"}`,
    `${getPaper(c)?.label} | Calculator: ${getPaper(c)?.calculator}`, `Domain: ${c.domain} | Outcome: ${c.outcome || "Unmapped"}`,
    `Placement: ${q.subject} / ${q.topic} / ${q.subtopic}`, `Target: ${c.ao} | Paper-level AO1 ${c.ao1}% / AO2 ${100-c.ao1}% | Marks: ${q.marks ?? c.marks}`,
    "\n2. QUESTION STEM & STIMULUS", q.question_stem || "", q.question_text || "", show(q.question_parts || []), `Figure: ${q.image_url || q.visual_image_url || "Not attached"}`,
    "\n3. STRUCTURED MARK SCHEME", ...(q.marking_points || []).map(show),
    "\n4. INDEPENDENT EXPERT VETTING", `Reviewer: ${m.verification.reviewer || "Not assigned"} | Verdict: ${m.verification.verdict}`,
    `Content changed since review: ${m.reviewedContent === questionFingerprint(q) ? "No" : "Yes / not reviewed"}`,
    `Solution: ${m.verification.solve || "Not supplied"}`, `Alternative methods: ${m.verification.alternatives || "Not supplied"}`, `Boundary check: ${m.verification.boundary || "Not supplied"}`,
    "\n5. ARITHMETIC & SYMBOLIC QA", `Precision: ${c.precision}`, m.qa.result, `Evidence: ${show({ ...m.qa, result: undefined })}`,
    "\n6. MODEL RESPONSE", q.model_answer || "Not supplied", `\nGeneration provenance: ${q.generated_by_provider || "Manual / unknown"} / ${q.generated_by_model || "Not recorded"}`,
  ].join("\n");
}