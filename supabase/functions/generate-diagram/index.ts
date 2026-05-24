/// <reference lib="deno.ns" />

// Z-Scribe Visual Engine v3
// Fixes:
// - weak random-box diagrams
// - classification visuals
// - tables/graphs/flowcharts/formula cards
// - bad cache reuse
// - no bucket creation
// - safer fallback templates

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type VisualKind =
  | "labelled_diagram"
  | "diagram"
  | "table"
  | "comparison"
  | "flowchart"
  | "process"
  | "cycle"
  | "graph"
  | "bar_chart"
  | "formula"
  | "classification_tree"
  | "checklist"
  | "auto";

type VisualResult = {
  svgCode: string;
  title: string;
  description: string;
  visualType: VisualKind | string;
  labels: unknown[];
  provider: string;
};

const ALLOWED: VisualKind[] = [
  "labelled_diagram",
  "diagram",
  "table",
  "comparison",
  "flowchart",
  "process",
  "cycle",
  "graph",
  "bar_chart",
  "formula",
  "classification_tree",
  "checklist",
  "auto",
];

const clean = (v: unknown) => String(v || "").trim();

const asKind = (v: unknown): VisualKind => {
  const x = clean(v).toLowerCase() as VisualKind;
  return ALLOWED.includes(x) ? x : "auto";
};

const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c] as string,
  );

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);

  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json(
        {
          error: "Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.",
        },
        500,
      );
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userErr,
    } = await authClient.auth.getUser();

    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(supabaseUrl, serviceKey);
    const userEmail = user.email?.toLowerCase() || "";

    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);

    const roleSet = new Set((roles || []).map((r: any) => r.role));

    const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

    const isAdmin =
      userEmail === "saggyphiri@outlook.com" ||
      roleSet.has("admin") ||
      roleSet.has("super_admin") ||
      roleSet.has("content_editor") ||
      roleSet.has("visuals_editor") ||
      profile?.role === "admin" ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "visuals_editor";

    if (!isAdmin) {
      return json(
        {
          error: "Forbidden: admin or visuals editor required",
          email: userEmail,
        },
        403,
      );
    }

    const body = await req.json().catch(() => ({}));

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const requestedKind = asKind(body.visualType || body.visual_type || "auto");
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) return json({ error: "Missing prompt" }, 400);
    if (prompt.length > 3000) return json({ error: "Prompt too long" }, 400);

    const normalized = `${subject || ""}|${topic || ""}|${subtopic || ""}|${requestedKind}|${prompt}`.toLowerCase();

    const hash = await sha256(normalized);

    if (!forceRegenerate) {
      const { data: cached } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cached?.image_url && cached?.svg_code && !isBadSvg(cached.svg_code)) {
        return json({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code,
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || subtopic || topic || "Diagram",
          description: cached.description || "",
          visualType: cached.visual_type || requestedKind,
          labels: cached.labels || [],
        });
      }
    }

    const kind = requestedKind === "auto" ? classifyKind({ prompt, subject, topic, subtopic }) : requestedKind;

    const result = await buildBestVisual({
      prompt,
      subject,
      topic,
      subtopic,
      kind,
      userId: user.id,
    });

    const imageUrl = await uploadSvg(supabase, result.svgCode, `${hash}${forceRegenerate ? `-${Date.now()}` : ""}`);

    await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
        svg_code: result.svgCode,
        provider: result.provider,
        title: result.title,
        description: result.description,
        visual_type: result.visualType,
        labels: result.labels || [],
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "prompt_hash" },
    );

    if (saveToVisuals && subject && topic && subtopic) {
      await supabase
        .from("zscribe_visuals")
        .insert({
          subject,
          topic,
          subtopic,
          visual_type: result.visualType,
          title: result.title,
          description: result.description,
          svg_code: result.svgCode,
          image_url: imageUrl,
          labels: result.labels || [],
          status: "needs_review",
          generated_by_provider: result.provider,
          created_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) console.error("zscribe_visuals insert error:", error.message);
        });
    }

    return json({
      imageUrl,
      svgCode: result.svgCode,
      cached: false,
      provider: result.provider,
      title: result.title,
      description: result.description,
      visualType: result.visualType,
      labels: result.labels || [],
    });
  } catch (e) {
    console.error("generate-diagram error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

function classifyKind(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
}): VisualKind {
  const text = `${args.prompt} ${args.subtopic || ""} ${args.topic || ""} ${args.subject || ""}`.toLowerCase();

  if (
    text.includes("vertebrate") ||
    text.includes("mammal") ||
    text.includes("bird") ||
    text.includes("reptile") ||
    text.includes("amphibian") ||
    text.includes("fish")
  ) {
    return "comparison";
  }

  if (
    text.includes("mrs gren") ||
    text.includes("characteristics of living organisms") ||
    text.includes("movement respiration sensitivity growth reproduction excretion nutrition")
  ) {
    return "checklist";
  }

  if (
    text.includes("plant groups") ||
    text.includes("angiosperm") ||
    text.includes("gymnosperm") ||
    text.includes("fern")
  ) {
    return "comparison";
  }

  if (text.includes("kingdom") || text.includes("five kingdoms") || text.includes("classification")) {
    return "comparison";
  }

  if (text.includes("dialysis") && text.includes("transplant")) return "comparison";
  if (text.includes("kidney transplant")) return "flowchart";
  if (text.includes("rate of reaction") || text.includes("temperature affects")) return "graph";
  if (/\b(compare|vs|versus|advantage|disadvantage|pros? and cons)\b/.test(text)) {
    return "comparison";
  }
  if (/\b(formula|equation|=|calculate)\b/.test(text)) return "formula";
  if (/\b(cycle|water cycle|carbon cycle|nitrogen cycle|life cycle)\b/.test(text)) {
    return "cycle";
  }
  if (/\b(graph|axis|plot|line graph|trend|curve)\b/.test(text)) return "graph";
  if (/\b(bar chart|histogram)\b/.test(text)) return "bar_chart";
  if (/\b(flow|process|steps|stages|procedure|method|setup|apparatus)\b/.test(text)) {
    return "flowchart";
  }
  if (/\b(table|properties|features|characteristics)\b/.test(text)) return "table";

  if (
    /\b(cell|leaf|nephron|heart|lung|alveol|flower|xylem|phloem|atom|molecule|circuit|ray diagram|eye|ear)\b/.test(text)
  ) {
    return "labelled_diagram";
  }

  return "labelled_diagram";
}

async function buildBestVisual(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
  userId: string;
}): Promise<VisualResult> {
  const template = matchKnownTemplate(args);
  if (template) return { ...template, provider: "template" };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = await callWithFallback(
        [
          {
            role: "system",
            content:
              "You are Z-Scribe Visual Engine. Return VALID JSON only. No markdown. No raw SVG unless inside the JSON field.",
          },
          {
            role: "user",
            content: buildSpecPrompt(args, attempt > 0),
          },
        ],
        {
          functionName: "generate-diagram",
          userId: args.userId,
        },
      );

      const spec = safeJson(out.text);
      const rendered = renderFromSpec(spec, args);
      const issue = validateVisual(rendered.svgCode, spec, args.kind);

      if (!issue) {
        return {
          ...rendered,
          provider: out.provider || "ai-router",
        };
      }

      console.warn("Rejected AI visual:", issue);
    } catch (e) {
      if (isCreditsExhaustedError(e)) break;
      console.warn("AI visual attempt failed:", e instanceof Error ? e.message : e);
    }
  }

  return {
    ...smartFallback(args),
    provider: "smart-fallback",
  };
}

function buildSpecPrompt(
  args: {
    prompt: string;
    subject: string | null;
    topic: string | null;
    subtopic: string | null;
    kind: VisualKind;
  },
  stricter: boolean,
) {
  return `
Create a STRUCTURED JSON SPEC for an LGCSE educational visual.

Do NOT output raw SVG directly.
Do NOT output markdown.
Do NOT output base64.
Do NOT make random coloured rectangles.
Do NOT make huge empty white space.
Do NOT invent biology facts.

Subject: ${args.subject || "n/a"}
Topic: ${args.topic || "n/a"}
Subtopic: ${args.subtopic || "n/a"}
Visual type: ${args.kind}
Request: ${args.prompt}

Return JSON only:

{
  "visual_type": "${args.kind}",
  "title": "short student-friendly title",
  "caption": "1 sentence caption",
  "labels": [
    { "label": "Cell wall", "x": 120, "y": 80, "target_x": 200, "target_y": 140 }
  ],
  "nodes": [
    { "id": "n1", "text": "Step 1" }
  ],
  "edges": [
    { "from": "n1", "to": "n2", "label": "causes" }
  ],
  "rows": [
    ["Feature", "Option A", "Option B"],
    ["Example", "Example A", "Example B"]
  ],
  "axes": {
    "x_label": "Temperature (°C)",
    "y_label": "Rate of reaction",
    "x_max": 100,
    "y_max": 100
  },
  "series": [
    { "name": "Trend", "points": [[0,10],[20,25],[40,60],[60,85],[80,95]] }
  ],
  "bars": [
    { "label": "A", "value": 5 }
  ],
  "formula": {
    "expression": "speed = distance / time",
    "symbols": [
      { "sym": "speed", "meaning": "how fast something moves", "unit": "m/s" }
    ],
    "example": "distance = 100 m, time = 20 s, speed = 5 m/s"
  }
}

Rules:
- Tables/comparisons must have a header row and at least 4 useful rows.
- Flowcharts/processes must have 3–6 steps.
- Labelled diagrams must have 4–10 meaningful labels.
- Graphs must have axes, labels, and sensible data.
- Classification topics should normally be comparison tables or feature matrices.
- Keep text short and readable on mobile.
- Use syllabus-safe facts only.
${stricter ? "STRICT MODE: previous output was weak. Add more rows/labels/nodes and make it exam useful." : ""}
`;
}

function safeJson(text: string): any {
  const stripped = clean(text)
    .replace(/```json\s*|\s*```/g, "")
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    // continue
  }

  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");

  if (start >= 0 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {
      return {};
    }
  }

  return {};
}

function renderFromSpec(
  spec: any,
  args: {
    kind: VisualKind;
    subtopic: string | null;
    topic: string | null;
    prompt: string;
  },
) {
  const title = clean(spec?.title) || args.subtopic || args.topic || "Study Visual";
  const description = clean(spec?.caption) || `Educational ${args.kind} visual.`;
  const kind = asKind(spec?.visual_type || args.kind);
  const labels = Array.isArray(spec?.labels) ? spec.labels : [];

  let svgCode = "";

  switch (kind) {
    case "table":
    case "comparison":
      svgCode = renderTable(title, spec?.rows || []);
      break;
    case "checklist":
      svgCode = renderTable(title, spec?.rows || []);
      break;
    case "flowchart":
    case "process":
      svgCode = renderFlow(title, spec?.nodes || [], spec?.edges || []);
      break;
    case "cycle":
      svgCode = renderCycle(
        title,
        (spec?.nodes || []).map((n: any) => clean(n.text || n)),
      );
      break;
    case "graph":
      svgCode = renderGraph(title, spec?.axes || {}, spec?.series || []);
      break;
    case "bar_chart":
      svgCode = renderBars(title, spec?.bars || []);
      break;
    case "formula":
      svgCode = renderFormula(title, spec?.formula || {});
      break;
    case "classification_tree":
      svgCode = renderTree(title, spec?.nodes || [], spec?.edges || []);
      break;
    default:
      svgCode = renderLabelled(title, labels);
  }

  return {
    svgCode: sanitizeSvg(svgCode),
    title,
    description,
    visualType: kind,
    labels,
  };
}

function validateVisual(svg: string, spec: any, kind: VisualKind): string | null {
  if (!svg || !svg.includes("<svg") || !svg.includes("</svg>")) return "missing svg";
  if (!svg.includes("viewBox")) return "missing viewBox";
  if (isBadSvg(svg)) return "bad svg";

  const textCount = (svg.match(/<text/g) || []).length;
  if (textCount < 3) return "not enough text labels";

  if (kind === "table" || kind === "comparison" || kind === "checklist") {
    if (!Array.isArray(spec?.rows) || spec.rows.length < 3) {
      return "table needs rows";
    }
  }

  if (kind === "labelled_diagram") {
    if (Array.isArray(spec?.labels) && spec.labels.length < 3) {
      return "labelled diagram needs labels";
    }
  }

  return null;
}

function isBadSvg(svg: string) {
  const s = clean(svg).toLowerCase();

  return (
    s.length < 700 ||
    s.includes("...") ||
    s.includes("placeholder") ||
    s.includes("data:image") ||
    s.includes("[visual") ||
    s.includes("[diagram") ||
    s.includes("base64") ||
    !s.includes("</svg>")
  );
}

function sanitizeSvg(svg: string): string {
  let s = clean(svg);

  if (!s.includes("<svg")) throw new Error("Invalid SVG: missing <svg>");

  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "");
  s = s.replace(/javascript\s*:/gi, "");

  if (!/xmlns=/.test(s)) {
    s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!/viewBox=/.test(s)) {
    s = s.replace(/<svg/i, '<svg viewBox="0 0 800 500"');
  }

  return s;
}

async function ensureBucket(supabase: any, bucket: string) {
  const { data: buckets, error } = await supabase.storage.listBuckets();

  if (error) {
    console.error("Could not list buckets:", error.message);
    return;
  }

  if (buckets?.some((b: any) => b.name === bucket)) return;

  const { error: createError } = await supabase.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

async function uploadSvg(supabase: any, svg: string, hash: string): Promise<string> {
  await ensureBucket(supabase, "diagram-images");

  const path = `generated/${hash}.svg`;
  const bytes = new TextEncoder().encode(svg);

  const { error } = await supabase.storage.from("diagram-images").upload(path, bytes, {
    contentType: "image/svg+xml",
    upsert: true,
  });

  if (error) throw new Error(`SVG upload failed: ${error.message}`);

  const { data } = supabase.storage.from("diagram-images").getPublicUrl(path);

  if (!data?.publicUrl) throw new Error("No public URL returned for SVG");

  return data.publicUrl;
}

const SVG_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">`;

const STYLE = `
<defs>
  <style>
    .bg{fill:#ffffff}
    .title{fill:#111827;font:800 25px Arial,sans-serif}
    .small{fill:#475569;font:13px Arial,sans-serif}
    .text{fill:#1f2937;font:15px Arial,sans-serif}
    .bold{font-weight:800}
    .muted{fill:#64748b;font:12px Arial,sans-serif}
    .line{stroke:#c4b5fd;stroke-width:1.6}
    .accent{stroke:#7c3aed;stroke-width:2}
    .node{fill:#f5f3ff;stroke:#7c3aed;stroke-width:2}
    .head{fill:#ede9fe}
  </style>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="#7c3aed"/>
  </marker>
</defs>
<rect class="bg" width="800" height="500"/>
`;

function svgWrap(title: string, inner: string) {
  return `${SVG_OPEN}${STYLE}<text class="title" x="40" y="48">${esc(title)}</text>${inner}</svg>`;
}

function shortText(value: unknown, max = 28) {
  const s = clean(value);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function renderTable(title: string, rows: any[][]) {
  if (!Array.isArray(rows) || rows.length < 2) {
    rows = [
      ["Feature", "Option A", "Option B"],
      ["Meaning", "Key idea", "Main detail"],
      ["Example", "Example A", "Example B"],
      ["Exam tip", "Use keywords", "Be specific"],
    ];
  }

  const safeRows = rows.slice(0, 8).map((r) => (Array.isArray(r) ? r : [String(r)]));
  const cols = Math.max(...safeRows.map((r) => r.length), 2);
  const x0 = 35;
  const y0 = 80;
  const tableW = 730;
  const colW = tableW / cols;
  const rowH = Math.min(46, 360 / safeRows.length);

  let out = `
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH * safeRows.length}" rx="14" fill="#ffffff" stroke="#7c3aed" stroke-width="2"/>
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH}" rx="14" class="head"/>
  `;

  safeRows.forEach((row, ri) => {
    const y = y0 + ri * rowH;

    if (ri > 0) {
      out += `<line x1="${x0}" y1="${y}" x2="${x0 + tableW}" y2="${y}" class="line"/>`;
    }

    for (let ci = 1; ci < cols; ci++) {
      const x = x0 + ci * colW;
      out += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + rowH * safeRows.length}" class="line"/>`;
    }

    for (let ci = 0; ci < cols; ci++) {
      const cell = row[ci] ?? "";
      out += `<text class="${ri === 0 ? "text bold" : "small"}" x="${
        x0 + ci * colW + 10
      }" y="${y + rowH * 0.62}">${esc(shortText(cell, ci === 0 ? 22 : 24))}</text>`;
    }
  });

  out += `<text class="muted" x="400" y="470" text-anchor="middle">Table generated for revision and exam practice</text>`;

  return svgWrap(title, out);
}

function renderFlow(title: string, nodes: any[], _edges: any[]) {
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [
      { id: "a", text: "Start" },
      { id: "b", text: "Key step" },
      { id: "c", text: "Result" },
    ];
  }

  const safeNodes = nodes.slice(0, 5);
  const boxW = 130;
  const boxH = 78;
  const gap = (730 - safeNodes.length * boxW) / Math.max(1, safeNodes.length - 1);
  const y = 210;

  let out = "";

  safeNodes.forEach((n, i) => {
    const x = 35 + i * (boxW + gap);

    out += `
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="16" class="node"/>
    <circle cx="${x + 24}" cy="${y + 24}" r="16" fill="#7c3aed"/>
    <text x="${x + 24}" y="${y + 30}" text-anchor="middle" fill="#ffffff" font="800 15px Arial">${i + 1}</text>
    <text class="text bold" x="${x + boxW / 2}" y="${y + 49}" text-anchor="middle">${esc(shortText(n.text || n, 18))}</text>
    `;

    if (i < safeNodes.length - 1) {
      out += `<line x1="${x + boxW}" y1="${y + boxH / 2}" x2="${x + boxW + gap - 8}" y2="${y + boxH / 2}" stroke="#7c3aed" stroke-width="3" marker-end="url(#arrow)"/>`;
    }
  });

  out += `<text class="muted" x="400" y="380" text-anchor="middle">Follow the arrows from left to right.</text>`;

  return svgWrap(title, out);
}

function renderCycle(title: string, steps: string[]) {
  if (!steps?.length) steps = ["Stage 1", "Stage 2", "Stage 3", "Stage 4"];

  const safeSteps = steps.slice(0, 6);
  const cx = 400;
  const cy = 275;
  const r = 145;

  let out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c4b5fd" stroke-width="3" stroke-dasharray="8 8"/>`;

  safeSteps.forEach((step, i) => {
    const a = (i / safeSteps.length) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;

    out += `
    <circle cx="${x}" cy="${y}" r="43" class="node"/>
    <text x="${x}" y="${y - 6}" text-anchor="middle" fill="#1e1b4b" font="800 15px Arial">${i + 1}</text>
    <text class="small" x="${x}" y="${y + 13}" text-anchor="middle">${esc(shortText(step, 14))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderGraph(title: string, axes: any, series: any[]) {
  const xLabel = clean(axes?.x_label) || "x";
  const yLabel = clean(axes?.y_label) || "y";
  const xMax = Number(axes?.x_max) || 100;
  const yMax = Number(axes?.y_max) || 100;

  const ox = 95;
  const oy = 420;
  const w = 640;
  const h = 320;

  const data =
    Array.isArray(series) && series.length
      ? series
      : [
          {
            name: "Trend",
            points: [
              [0, 5],
              [20, 20],
              [40, 55],
              [60, 80],
              [80, 92],
              [100, 96],
            ],
          },
        ];

  let out = `
  <line x1="${ox}" y1="${oy - h}" x2="${ox}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <line x1="${ox}" y1="${oy}" x2="${ox + w}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <text class="small bold" x="${ox + w / 2}" y="${oy + 42}" text-anchor="middle">${esc(xLabel)}</text>
  <text class="small bold" x="28" y="${oy - h / 2}" transform="rotate(-90 28 ${oy - h / 2})" text-anchor="middle">${esc(yLabel)}</text>
  `;

  for (let i = 1; i <= 5; i++) {
    const y = oy - (i / 5) * h;
    out += `<line x1="${ox}" y1="${y}" x2="${ox + w}" y2="${y}" stroke="#e2e8f0"/>`;
  }

  data.slice(0, 2).forEach((s: any, idx: number) => {
    const pts = Array.isArray(s.points) ? s.points : [];
    const color = idx === 0 ? "#7c3aed" : "#06b6d4";

    let d = "";

    pts.forEach((p: any, j: number) => {
      const x = ox + (Number(p[0]) / xMax) * w;
      const y = oy - (Number(p[1]) / yMax) * h;
      d += `${j === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
    });

    out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
    out += `<text class="small bold" x="${ox + w - 120}" y="${105 + idx * 24}" fill="${color}">${esc(s.name || "Trend")}</text>`;
  });

  return svgWrap(title, out);
}

function renderBars(title: string, bars: any[]) {
  const data =
    Array.isArray(bars) && bars.length
      ? bars.slice(0, 8)
      : [
          { label: "A", value: 6 },
          { label: "B", value: 9 },
          { label: "C", value: 4 },
        ];

  const ox = 90;
  const oy = 420;
  const w = 640;
  const h = 320;
  const max = Math.max(...data.map((b) => Number(b.value) || 0), 1);
  const slot = w / data.length;
  const barW = slot * 0.62;

  let out = `
  <line x1="${ox}" y1="${oy - h}" x2="${ox}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <line x1="${ox}" y1="${oy}" x2="${ox + w}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  `;

  data.forEach((b, i) => {
    const bh = ((Number(b.value) || 0) / max) * (h - 20);
    const x = ox + i * slot + slot * 0.18;
    const y = oy - bh;

    out += `
    <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="7" fill="#7c3aed"/>
    <text class="small bold" x="${x + barW / 2}" y="${y - 8}" text-anchor="middle">${esc(b.value)}</text>
    <text class="small" x="${x + barW / 2}" y="${oy + 22}" text-anchor="middle">${esc(shortText(b.label, 12))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderFormula(title: string, f: any) {
  const expr = clean(f?.expression) || "formula = known values";
  const syms = Array.isArray(f?.symbols) ? f.symbols : [];
  const example = clean(f?.example);

  let out = `
  <rect x="70" y="90" width="660" height="110" rx="22" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>
  <text x="400" y="158" text-anchor="middle" fill="#1e1b4b" font="800 33px Arial">${esc(expr)}</text>
  <text class="text bold" x="90" y="245">Symbols / meanings:</text>
  `;

  const list = syms.length
    ? syms.slice(0, 6)
    : [
        { sym: "value", meaning: "known quantity", unit: "" },
        { sym: "answer", meaning: "what you calculate", unit: "" },
      ];

  list.forEach((s: any, i: number) => {
    out += `<text class="small" x="110" y="${275 + i * 24}">• ${esc(s.sym)} — ${esc(s.meaning)}${s.unit ? ` (${esc(s.unit)})` : ""}</text>`;
  });

  if (example) {
    out += `
    <rect x="455" y="245" width="275" height="120" rx="14" fill="#f8fafc" stroke="#cbd5e1"/>
    <text class="small bold" x="475" y="275">Example:</text>
    <text class="small" x="475" y="302">${esc(shortText(example, 36))}</text>
    `;
  }

  return svgWrap(title, out);
}

function renderTree(title: string, nodes: any[], _edges: any[]) {
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [
      { id: "root", text: "Living organisms" },
      { id: "a", text: "Group A" },
      { id: "b", text: "Group B" },
      { id: "c", text: "Group C" },
    ];
  }

  const root = nodes[0];
  const children = nodes.slice(1, 6);

  let out = `
  <rect x="300" y="95" width="200" height="58" rx="14" class="node"/>
  <text class="text bold" x="400" y="130" text-anchor="middle">${esc(shortText(root.text || root, 24))}</text>
  `;

  const boxW = 130;
  const startX = (800 - children.length * boxW - (children.length - 1) * 18) / 2;

  children.forEach((c, i) => {
    const x = startX + i * (boxW + 18);
    const y = 280;
    out += `
    <line x1="400" y1="153" x2="${x + boxW / 2}" y2="${y}" stroke="#7c3aed" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="${boxW}" height="64" rx="13" class="node"/>
    <text class="small bold" x="${x + boxW / 2}" y="${y + 37}" text-anchor="middle">${esc(shortText(c.text || c, 16))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderLabelled(title: string, labels: any[]) {
  const safeLabels =
    Array.isArray(labels) && labels.length >= 3
      ? labels.slice(0, 10)
      : [
          { label: "Main part", x: 130, y: 110, target_x: 350, target_y: 230 },
          { label: "Structure", x: 660, y: 115, target_x: 470, target_y: 230 },
          { label: "Function", x: 130, y: 390, target_x: 350, target_y: 320 },
          { label: "Feature", x: 660, y: 390, target_x: 470, target_y: 320 },
        ];

  let out = `
  <ellipse cx="400" cy="275" rx="175" ry="120" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>
  <text class="text bold" x="400" y="280" text-anchor="middle">${esc(shortText(title, 30))}</text>
  `;

  safeLabels.forEach((p) => {
    const x = Number(p.x) || 100;
    const y = Number(p.y) || 100;
    const tx = Number(p.target_x) || 400;
    const ty = Number(p.target_y) || 270;

    out += `
    <line x1="${tx}" y1="${ty}" x2="${x}" y2="${y}" stroke="#7c3aed" stroke-width="2" stroke-dasharray="5 4"/>
    <circle cx="${tx}" cy="${ty}" r="5" fill="#06b6d4"/>
    <rect x="${x - 58}" y="${y - 16}" width="116" height="30" rx="8" fill="#ffffff" stroke="#7c3aed"/>
    <text class="small bold" x="${x}" y="${y + 4}" text-anchor="middle">${esc(shortText(p.label, 16))}</text>
    `;
  });

  return svgWrap(title, out);
}

function matchKnownTemplate(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
}): Omit<VisualResult, "provider"> | null {
  const t = `${args.prompt} ${args.subtopic || ""} ${args.topic || ""} ${args.subject || ""}`.toLowerCase();

  if (
    t.includes("vertebrate") ||
    t.includes("mammals") ||
    t.includes("birds") ||
    t.includes("reptiles") ||
    t.includes("amphibians") ||
    t.includes("fish")
  ) {
    return templateVertebrateClassification();
  }

  if (
    t.includes("characteristics of living organisms") ||
    t.includes("mrs gren") ||
    t.includes("movement respiration sensitivity growth reproduction excretion nutrition")
  ) {
    return templateMrsGren();
  }

  if (t.includes("plant groups") || t.includes("angiosperm") || t.includes("gymnosperm") || t.includes("fern")) {
    return templatePlantGroups();
  }

  if (t.includes("five kingdoms") || t.includes("kingdom classification") || t.includes("kingdoms of living things")) {
    return templateFiveKingdoms();
  }

  if (t.includes("dialysis") && t.includes("transplant")) {
    return templateDialysisVsTransplant();
  }

  if (t.includes("kidney transplant")) {
    return templateKidneyTransplantFlow();
  }

  if (t.includes("rate of reaction") || t.includes("temperature affects rate")) {
    return templateRateTemperatureGraph();
  }

  if (t.includes("animal cell")) return templateAnimalCell();
  if (t.includes("plant cell")) return templatePlantCell();
  if (t.includes("food chain")) return templateFoodChain();
  if (t.includes("simple circuit") || t.includes("series circuit")) return templateSimpleCircuit();

  return null;
}

function templateVertebrateClassification() {
  return {
    title: "Vertebrate classification",
    description: "Comparison of the five vertebrate classes.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Vertebrate classification", [
      ["Class", "Body covering", "Reproduction", "Respiration", "Body temp."],
      ["Fish", "Scales", "Eggs in water", "Gills", "Variable"],
      ["Amphibians", "Moist skin", "Eggs in water", "Lungs/skin", "Variable"],
      ["Reptiles", "Dry scales", "Eggs on land", "Lungs", "Variable"],
      ["Birds", "Feathers", "Eggs with shells", "Lungs", "Constant"],
      ["Mammals", "Hair/fur", "Live young mostly", "Lungs", "Constant"],
    ]),
  };
}

function templateMrsGren() {
  return {
    title: "Characteristics of living organisms",
    description: "MRS GREN checklist for living organisms.",
    visualType: "checklist",
    labels: [],
    svgCode: renderTable("Characteristics of living organisms", [
      ["Characteristic", "Meaning", "Example"],
      ["Movement", "Change position", "Roots grow downwards"],
      ["Respiration", "Release energy", "Glucose broken down"],
      ["Sensitivity", "Respond to stimuli", "Plant bends to light"],
      ["Growth", "Increase in size", "Seedling grows"],
      ["Reproduction", "Make offspring", "Seeds / young"],
      ["Excretion", "Remove waste", "CO₂ / urea"],
      ["Nutrition", "Obtain food", "Photosynthesis / feeding"],
    ]),
  };
}

function templatePlantGroups() {
  return {
    title: "Major plant groups",
    description: "Comparison of common plant groups.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Major plant groups", [
      ["Group", "Reproduction", "Seeds", "Flowers/cones", "Example"],
      ["Angiosperms", "Seeds", "Present", "Flowers", "Maize / rose"],
      ["Gymnosperms", "Seeds", "Present", "Cones", "Pine"],
      ["Ferns", "Spores", "Absent", "No flowers", "Fern"],
      ["Mosses", "Spores", "Absent", "No flowers", "Moss"],
    ]),
  };
}

function templateFiveKingdoms() {
  return {
    title: "Five kingdoms",
    description: "Features used to classify organisms into kingdoms.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Five kingdoms", [
      ["Kingdom", "Cell type", "Cell wall", "Nutrition", "Example"],
      ["Animals", "Multicellular", "Absent", "Feed on organisms", "Human"],
      ["Plants", "Multicellular", "Cellulose", "Photosynthesis", "Maize"],
      ["Fungi", "Mostly multicellular", "Chitin", "Saprotrophic", "Mushroom"],
      ["Protoctists", "Mostly unicellular", "Variable", "Varies", "Amoeba"],
      ["Prokaryotes", "Unicellular", "Present", "Varies", "Bacteria"],
    ]),
  };
}

function templateDialysisVsTransplant() {
  return {
    title: "Dialysis vs kidney transplant",
    description: "Comparison of two treatments for kidney failure.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Dialysis vs transplant", [
      ["Feature", "Dialysis", "Kidney transplant"],
      ["What it does", "Filters blood regularly", "Replaces failed kidney"],
      ["Advantage", "No surgery needed at first", "More normal lifestyle"],
      ["Disadvantage", "Time-consuming", "Risk of rejection"],
      ["Need", "Repeated sessions", "Donor + immunosuppressants"],
    ]),
  };
}

function templateKidneyTransplantFlow() {
  return {
    title: "Kidney transplant process",
    description: "Main steps in a kidney transplant.",
    visualType: "flowchart",
    labels: [],
    svgCode: renderFlow(
      "Kidney transplant process",
      [
        { text: "Kidney failure" },
        { text: "Donor match" },
        { text: "Surgery" },
        { text: "New kidney works" },
        { text: "Anti-rejection drugs" },
      ],
      [],
    ),
  };
}

function templateRateTemperatureGraph() {
  return {
    title: "Temperature and rate of reaction",
    description: "Rate usually increases as temperature rises.",
    visualType: "graph",
    labels: [],
    svgCode: renderGraph(
      "Temperature and rate of reaction",
      {
        x_label: "Temperature (°C)",
        y_label: "Rate of reaction",
        x_max: 100,
        y_max: 100,
      },
      [
        {
          name: "Rate",
          points: [
            [0, 5],
            [20, 22],
            [40, 50],
            [60, 75],
            [80, 90],
            [100, 98],
          ],
        },
      ],
    ),
  };
}

function templateAnimalCell() {
  return {
    title: "Animal cell",
    description: "Labelled animal cell with key organelles.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Animal cell", [
      { label: "Cell membrane", x: 135, y: 100, target_x: 310, target_y: 220 },
      { label: "Cytoplasm", x: 135, y: 250, target_x: 380, target_y: 285 },
      { label: "Nucleus", x: 135, y: 395, target_x: 410, target_y: 275 },
      { label: "Mitochondrion", x: 665, y: 130, target_x: 490, target_y: 235 },
      { label: "Ribosomes", x: 665, y: 330, target_x: 455, target_y: 325 },
    ]),
  };
}

function templatePlantCell() {
  return {
    title: "Plant cell",
    description: "Labelled plant cell with key organelles.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Plant cell", [
      { label: "Cell wall", x: 130, y: 100, target_x: 290, target_y: 210 },
      { label: "Cell membrane", x: 130, y: 220, target_x: 315, target_y: 230 },
      { label: "Vacuole", x: 665, y: 150, target_x: 460, target_y: 260 },
      { label: "Chloroplast", x: 665, y: 295, target_x: 465, target_y: 335 },
      { label: "Nucleus", x: 130, y: 390, target_x: 390, target_y: 270 },
    ]),
  };
}

function templateFoodChain() {
  return {
    title: "Food chain",
    description: "Example showing energy flow.",
    visualType: "flowchart",
    labels: [],
    svgCode: renderFlow(
      "Food chain",
      [{ text: "Grass" }, { text: "Grasshopper" }, { text: "Frog" }, { text: "Snake" }],
      [],
    ),
  };
}

function templateSimpleCircuit() {
  return {
    title: "Simple circuit",
    description: "A simple series circuit.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Simple circuit", [
      { label: "Cell", x: 140, y: 110, target_x: 330, target_y: 245 },
      { label: "Switch", x: 650, y: 110, target_x: 470, target_y: 245 },
      { label: "Bulb", x: 140, y: 380, target_x: 330, target_y: 315 },
      { label: "Wires", x: 650, y: 380, target_x: 470, target_y: 315 },
    ]),
  };
}

function smartFallback(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
}): Omit<VisualResult, "provider"> {
  const title = args.subtopic || args.topic || "Study visual";

  if (args.kind === "table" || args.kind === "comparison" || args.kind === "checklist") {
    return {
      title,
      description: "Fallback comparison visual.",
      visualType: "comparison",
      labels: [],
      svgCode: renderTable(title, [
        ["Feature", "Meaning", "Exam link"],
        ["Key idea", "Main concept", "Use correct keywords"],
        ["Example", "Relevant example", "Link to question"],
        ["Common mistake", "Vague answer", "Be specific"],
      ]),
    };
  }

  if (args.kind === "flowchart" || args.kind === "process") {
    return {
      title,
      description: "Fallback process visual.",
      visualType: "flowchart",
      labels: [],
      svgCode: renderFlow(title, [{ text: "Start" }, { text: "Key step" }, { text: "Effect" }, { text: "Result" }], []),
    };
  }

  if (args.kind === "graph") {
    return {
      title,
      description: "Fallback graph visual.",
      visualType: "graph",
      labels: [],
      svgCode: renderGraph(title, {}, []),
    };
  }

  if (args.kind === "formula") {
    return {
      title,
      description: "Fallback formula card.",
      visualType: "formula",
      labels: [],
      svgCode: renderFormula(title, {}),
    };
  }

  return {
    title,
    description: "Fallback labelled visual.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled(title, []),
  };
} /// <reference lib="deno.ns" />

// Z-Scribe Visual Engine v3
// Fixes:
// - weak random-box diagrams
// - classification visuals
// - tables/graphs/flowcharts/formula cards
// - bad cache reuse
// - no bucket creation
// - safer fallback templates

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type VisualKind =
  | "labelled_diagram"
  | "diagram"
  | "table"
  | "comparison"
  | "flowchart"
  | "process"
  | "cycle"
  | "graph"
  | "bar_chart"
  | "formula"
  | "classification_tree"
  | "checklist"
  | "auto";

type VisualResult = {
  svgCode: string;
  title: string;
  description: string;
  visualType: VisualKind | string;
  labels: unknown[];
  provider: string;
};

const ALLOWED: VisualKind[] = [
  "labelled_diagram",
  "diagram",
  "table",
  "comparison",
  "flowchart",
  "process",
  "cycle",
  "graph",
  "bar_chart",
  "formula",
  "classification_tree",
  "checklist",
  "auto",
];

const clean = (v: unknown) => String(v || "").trim();

const asKind = (v: unknown): VisualKind => {
  const x = clean(v).toLowerCase() as VisualKind;
  return ALLOWED.includes(x) ? x : "auto";
};

const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c] as string,
  );

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);

  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json(
        {
          error: "Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.",
        },
        500,
      );
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userErr,
    } = await authClient.auth.getUser();

    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(supabaseUrl, serviceKey);
    const userEmail = user.email?.toLowerCase() || "";

    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);

    const roleSet = new Set((roles || []).map((r: any) => r.role));

    const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

    const isAdmin =
      userEmail === "saggyphiri@outlook.com" ||
      roleSet.has("admin") ||
      roleSet.has("super_admin") ||
      roleSet.has("content_editor") ||
      roleSet.has("visuals_editor") ||
      profile?.role === "admin" ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "visuals_editor";

    if (!isAdmin) {
      return json(
        {
          error: "Forbidden: admin or visuals editor required",
          email: userEmail,
        },
        403,
      );
    }

    const body = await req.json().catch(() => ({}));

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const requestedKind = asKind(body.visualType || body.visual_type || "auto");
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) return json({ error: "Missing prompt" }, 400);
    if (prompt.length > 3000) return json({ error: "Prompt too long" }, 400);

    const normalized = `${subject || ""}|${topic || ""}|${subtopic || ""}|${requestedKind}|${prompt}`.toLowerCase();

    const hash = await sha256(normalized);

    if (!forceRegenerate) {
      const { data: cached } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cached?.image_url && cached?.svg_code && !isBadSvg(cached.svg_code)) {
        return json({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code,
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || subtopic || topic || "Diagram",
          description: cached.description || "",
          visualType: cached.visual_type || requestedKind,
          labels: cached.labels || [],
        });
      }
    }

    const kind = requestedKind === "auto" ? classifyKind({ prompt, subject, topic, subtopic }) : requestedKind;

    const result = await buildBestVisual({
      prompt,
      subject,
      topic,
      subtopic,
      kind,
      userId: user.id,
    });

    const imageUrl = await uploadSvg(supabase, result.svgCode, `${hash}${forceRegenerate ? `-${Date.now()}` : ""}`);

    await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
        svg_code: result.svgCode,
        provider: result.provider,
        title: result.title,
        description: result.description,
        visual_type: result.visualType,
        labels: result.labels || [],
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "prompt_hash" },
    );

    if (saveToVisuals && subject && topic && subtopic) {
      await supabase
        .from("zscribe_visuals")
        .insert({
          subject,
          topic,
          subtopic,
          visual_type: result.visualType,
          title: result.title,
          description: result.description,
          svg_code: result.svgCode,
          image_url: imageUrl,
          labels: result.labels || [],
          status: "needs_review",
          generated_by_provider: result.provider,
          created_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) console.error("zscribe_visuals insert error:", error.message);
        });
    }

    return json({
      imageUrl,
      svgCode: result.svgCode,
      cached: false,
      provider: result.provider,
      title: result.title,
      description: result.description,
      visualType: result.visualType,
      labels: result.labels || [],
    });
  } catch (e) {
    console.error("generate-diagram error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

function classifyKind(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
}): VisualKind {
  const text = `${args.prompt} ${args.subtopic || ""} ${args.topic || ""} ${args.subject || ""}`.toLowerCase();

  if (
    text.includes("vertebrate") ||
    text.includes("mammal") ||
    text.includes("bird") ||
    text.includes("reptile") ||
    text.includes("amphibian") ||
    text.includes("fish")
  ) {
    return "comparison";
  }

  if (
    text.includes("mrs gren") ||
    text.includes("characteristics of living organisms") ||
    text.includes("movement respiration sensitivity growth reproduction excretion nutrition")
  ) {
    return "checklist";
  }

  if (
    text.includes("plant groups") ||
    text.includes("angiosperm") ||
    text.includes("gymnosperm") ||
    text.includes("fern")
  ) {
    return "comparison";
  }

  if (text.includes("kingdom") || text.includes("five kingdoms") || text.includes("classification")) {
    return "comparison";
  }

  if (text.includes("dialysis") && text.includes("transplant")) return "comparison";
  if (text.includes("kidney transplant")) return "flowchart";
  if (text.includes("rate of reaction") || text.includes("temperature affects")) return "graph";
  if (/\b(compare|vs|versus|advantage|disadvantage|pros? and cons)\b/.test(text)) {
    return "comparison";
  }
  if (/\b(formula|equation|=|calculate)\b/.test(text)) return "formula";
  if (/\b(cycle|water cycle|carbon cycle|nitrogen cycle|life cycle)\b/.test(text)) {
    return "cycle";
  }
  if (/\b(graph|axis|plot|line graph|trend|curve)\b/.test(text)) return "graph";
  if (/\b(bar chart|histogram)\b/.test(text)) return "bar_chart";
  if (/\b(flow|process|steps|stages|procedure|method|setup|apparatus)\b/.test(text)) {
    return "flowchart";
  }
  if (/\b(table|properties|features|characteristics)\b/.test(text)) return "table";

  if (
    /\b(cell|leaf|nephron|heart|lung|alveol|flower|xylem|phloem|atom|molecule|circuit|ray diagram|eye|ear)\b/.test(text)
  ) {
    return "labelled_diagram";
  }

  return "labelled_diagram";
}

async function buildBestVisual(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
  userId: string;
}): Promise<VisualResult> {
  const template = matchKnownTemplate(args);
  if (template) return { ...template, provider: "template" };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = await callWithFallback(
        [
          {
            role: "system",
            content:
              "You are Z-Scribe Visual Engine. Return VALID JSON only. No markdown. No raw SVG unless inside the JSON field.",
          },
          {
            role: "user",
            content: buildSpecPrompt(args, attempt > 0),
          },
        ],
        {
          functionName: "generate-diagram",
          userId: args.userId,
        },
      );

      const spec = safeJson(out.text);
      const rendered = renderFromSpec(spec, args);
      const issue = validateVisual(rendered.svgCode, spec, args.kind);

      if (!issue) {
        return {
          ...rendered,
          provider: out.provider || "ai-router",
        };
      }

      console.warn("Rejected AI visual:", issue);
    } catch (e) {
      if (isCreditsExhaustedError(e)) break;
      console.warn("AI visual attempt failed:", e instanceof Error ? e.message : e);
    }
  }

  return {
    ...smartFallback(args),
    provider: "smart-fallback",
  };
}

function buildSpecPrompt(
  args: {
    prompt: string;
    subject: string | null;
    topic: string | null;
    subtopic: string | null;
    kind: VisualKind;
  },
  stricter: boolean,
) {
  return `
Create a STRUCTURED JSON SPEC for an LGCSE educational visual.

Do NOT output raw SVG directly.
Do NOT output markdown.
Do NOT output base64.
Do NOT make random coloured rectangles.
Do NOT make huge empty white space.
Do NOT invent biology facts.

Subject: ${args.subject || "n/a"}
Topic: ${args.topic || "n/a"}
Subtopic: ${args.subtopic || "n/a"}
Visual type: ${args.kind}
Request: ${args.prompt}

Return JSON only:

{
  "visual_type": "${args.kind}",
  "title": "short student-friendly title",
  "caption": "1 sentence caption",
  "labels": [
    { "label": "Cell wall", "x": 120, "y": 80, "target_x": 200, "target_y": 140 }
  ],
  "nodes": [
    { "id": "n1", "text": "Step 1" }
  ],
  "edges": [
    { "from": "n1", "to": "n2", "label": "causes" }
  ],
  "rows": [
    ["Feature", "Option A", "Option B"],
    ["Example", "Example A", "Example B"]
  ],
  "axes": {
    "x_label": "Temperature (°C)",
    "y_label": "Rate of reaction",
    "x_max": 100,
    "y_max": 100
  },
  "series": [
    { "name": "Trend", "points": [[0,10],[20,25],[40,60],[60,85],[80,95]] }
  ],
  "bars": [
    { "label": "A", "value": 5 }
  ],
  "formula": {
    "expression": "speed = distance / time",
    "symbols": [
      { "sym": "speed", "meaning": "how fast something moves", "unit": "m/s" }
    ],
    "example": "distance = 100 m, time = 20 s, speed = 5 m/s"
  }
}

Rules:
- Tables/comparisons must have a header row and at least 4 useful rows.
- Flowcharts/processes must have 3–6 steps.
- Labelled diagrams must have 4–10 meaningful labels.
- Graphs must have axes, labels, and sensible data.
- Classification topics should normally be comparison tables or feature matrices.
- Keep text short and readable on mobile.
- Use syllabus-safe facts only.
${stricter ? "STRICT MODE: previous output was weak. Add more rows/labels/nodes and make it exam useful." : ""}
`;
}

function safeJson(text: string): any {
  const stripped = clean(text)
    .replace(/```json\s*|\s*```/g, "")
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    // continue
  }

  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");

  if (start >= 0 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {
      return {};
    }
  }

  return {};
}

function renderFromSpec(
  spec: any,
  args: {
    kind: VisualKind;
    subtopic: string | null;
    topic: string | null;
    prompt: string;
  },
) {
  const title = clean(spec?.title) || args.subtopic || args.topic || "Study Visual";
  const description = clean(spec?.caption) || `Educational ${args.kind} visual.`;
  const kind = asKind(spec?.visual_type || args.kind);
  const labels = Array.isArray(spec?.labels) ? spec.labels : [];

  let svgCode = "";

  switch (kind) {
    case "table":
    case "comparison":
      svgCode = renderTable(title, spec?.rows || []);
      break;
    case "checklist":
      svgCode = renderTable(title, spec?.rows || []);
      break;
    case "flowchart":
    case "process":
      svgCode = renderFlow(title, spec?.nodes || [], spec?.edges || []);
      break;
    case "cycle":
      svgCode = renderCycle(
        title,
        (spec?.nodes || []).map((n: any) => clean(n.text || n)),
      );
      break;
    case "graph":
      svgCode = renderGraph(title, spec?.axes || {}, spec?.series || []);
      break;
    case "bar_chart":
      svgCode = renderBars(title, spec?.bars || []);
      break;
    case "formula":
      svgCode = renderFormula(title, spec?.formula || {});
      break;
    case "classification_tree":
      svgCode = renderTree(title, spec?.nodes || [], spec?.edges || []);
      break;
    default:
      svgCode = renderLabelled(title, labels);
  }

  return {
    svgCode: sanitizeSvg(svgCode),
    title,
    description,
    visualType: kind,
    labels,
  };
}

function validateVisual(svg: string, spec: any, kind: VisualKind): string | null {
  if (!svg || !svg.includes("<svg") || !svg.includes("</svg>")) return "missing svg";
  if (!svg.includes("viewBox")) return "missing viewBox";
  if (isBadSvg(svg)) return "bad svg";

  const textCount = (svg.match(/<text/g) || []).length;
  if (textCount < 3) return "not enough text labels";

  if (kind === "table" || kind === "comparison" || kind === "checklist") {
    if (!Array.isArray(spec?.rows) || spec.rows.length < 3) {
      return "table needs rows";
    }
  }

  if (kind === "labelled_diagram") {
    if (Array.isArray(spec?.labels) && spec.labels.length < 3) {
      return "labelled diagram needs labels";
    }
  }

  return null;
}

function isBadSvg(svg: string) {
  const s = clean(svg).toLowerCase();

  return (
    s.length < 700 ||
    s.includes("...") ||
    s.includes("placeholder") ||
    s.includes("data:image") ||
    s.includes("[visual") ||
    s.includes("[diagram") ||
    s.includes("base64") ||
    !s.includes("</svg>")
  );
}

function sanitizeSvg(svg: string): string {
  let s = clean(svg);

  if (!s.includes("<svg")) throw new Error("Invalid SVG: missing <svg>");

  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "");
  s = s.replace(/javascript\s*:/gi, "");

  if (!/xmlns=/.test(s)) {
    s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!/viewBox=/.test(s)) {
    s = s.replace(/<svg/i, '<svg viewBox="0 0 800 500"');
  }

  return s;
}

async function ensureBucket(supabase: any, bucket: string) {
  const { data: buckets, error } = await supabase.storage.listBuckets();

  if (error) {
    console.error("Could not list buckets:", error.message);
    return;
  }

  if (buckets?.some((b: any) => b.name === bucket)) return;

  const { error: createError } = await supabase.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
  });

  if (createError) {
    console.error("Could not create bucket:", createError.message);
  }
}

async function uploadSvg(supabase: any, svg: string, hash: string): Promise<string> {
  await ensureBucket(supabase, "diagram-images");

  const path = `generated/${hash}.svg`;
  const bytes = new TextEncoder().encode(svg);

  const { error } = await supabase.storage.from("diagram-images").upload(path, bytes, {
    contentType: "image/svg+xml",
    upsert: true,
  });

  if (error) throw new Error(`SVG upload failed: ${error.message}`);

  const { data } = supabase.storage.from("diagram-images").getPublicUrl(path);

  if (!data?.publicUrl) throw new Error("No public URL returned for SVG");

  return data.publicUrl;
}

const SVG_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">`;

const STYLE = `
<defs>
  <style>
    .bg{fill:#ffffff}
    .title{fill:#111827;font:800 25px Arial,sans-serif}
    .small{fill:#475569;font:13px Arial,sans-serif}
    .text{fill:#1f2937;font:15px Arial,sans-serif}
    .bold{font-weight:800}
    .muted{fill:#64748b;font:12px Arial,sans-serif}
    .line{stroke:#c4b5fd;stroke-width:1.6}
    .accent{stroke:#7c3aed;stroke-width:2}
    .node{fill:#f5f3ff;stroke:#7c3aed;stroke-width:2}
    .head{fill:#ede9fe}
  </style>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="#7c3aed"/>
  </marker>
</defs>
<rect class="bg" width="800" height="500"/>
`;

function svgWrap(title: string, inner: string) {
  return `${SVG_OPEN}${STYLE}<text class="title" x="40" y="48">${esc(title)}</text>${inner}</svg>`;
}

function shortText(value: unknown, max = 28) {
  const s = clean(value);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function renderTable(title: string, rows: any[][]) {
  if (!Array.isArray(rows) || rows.length < 2) {
    rows = [
      ["Feature", "Option A", "Option B"],
      ["Meaning", "Key idea", "Main detail"],
      ["Example", "Example A", "Example B"],
      ["Exam tip", "Use keywords", "Be specific"],
    ];
  }

  const safeRows = rows.slice(0, 8).map((r) => (Array.isArray(r) ? r : [String(r)]));
  const cols = Math.max(...safeRows.map((r) => r.length), 2);
  const x0 = 35;
  const y0 = 80;
  const tableW = 730;
  const colW = tableW / cols;
  const rowH = Math.min(46, 360 / safeRows.length);

  let out = `
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH * safeRows.length}" rx="14" fill="#ffffff" stroke="#7c3aed" stroke-width="2"/>
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH}" rx="14" class="head"/>
  `;

  safeRows.forEach((row, ri) => {
    const y = y0 + ri * rowH;

    if (ri > 0) {
      out += `<line x1="${x0}" y1="${y}" x2="${x0 + tableW}" y2="${y}" class="line"/>`;
    }

    for (let ci = 1; ci < cols; ci++) {
      const x = x0 + ci * colW;
      out += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + rowH * safeRows.length}" class="line"/>`;
    }

    for (let ci = 0; ci < cols; ci++) {
      const cell = row[ci] ?? "";
      out += `<text class="${ri === 0 ? "text bold" : "small"}" x="${
        x0 + ci * colW + 10
      }" y="${y + rowH * 0.62}">${esc(shortText(cell, ci === 0 ? 22 : 24))}</text>`;
    }
  });

  out += `<text class="muted" x="400" y="470" text-anchor="middle">Table generated for revision and exam practice</text>`;

  return svgWrap(title, out);
}

function renderFlow(title: string, nodes: any[], _edges: any[]) {
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [
      { id: "a", text: "Start" },
      { id: "b", text: "Key step" },
      { id: "c", text: "Result" },
    ];
  }

  const safeNodes = nodes.slice(0, 5);
  const boxW = 130;
  const boxH = 78;
  const gap = (730 - safeNodes.length * boxW) / Math.max(1, safeNodes.length - 1);
  const y = 210;

  let out = "";

  safeNodes.forEach((n, i) => {
    const x = 35 + i * (boxW + gap);

    out += `
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="16" class="node"/>
    <circle cx="${x + 24}" cy="${y + 24}" r="16" fill="#7c3aed"/>
    <text x="${x + 24}" y="${y + 30}" text-anchor="middle" fill="#ffffff" font="800 15px Arial">${i + 1}</text>
    <text class="text bold" x="${x + boxW / 2}" y="${y + 49}" text-anchor="middle">${esc(shortText(n.text || n, 18))}</text>
    `;

    if (i < safeNodes.length - 1) {
      out += `<line x1="${x + boxW}" y1="${y + boxH / 2}" x2="${x + boxW + gap - 8}" y2="${y + boxH / 2}" stroke="#7c3aed" stroke-width="3" marker-end="url(#arrow)"/>`;
    }
  });

  out += `<text class="muted" x="400" y="380" text-anchor="middle">Follow the arrows from left to right.</text>`;

  return svgWrap(title, out);
}

function renderCycle(title: string, steps: string[]) {
  if (!steps?.length) steps = ["Stage 1", "Stage 2", "Stage 3", "Stage 4"];

  const safeSteps = steps.slice(0, 6);
  const cx = 400;
  const cy = 275;
  const r = 145;

  let out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c4b5fd" stroke-width="3" stroke-dasharray="8 8"/>`;

  safeSteps.forEach((step, i) => {
    const a = (i / safeSteps.length) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;

    out += `
    <circle cx="${x}" cy="${y}" r="43" class="node"/>
    <text x="${x}" y="${y - 6}" text-anchor="middle" fill="#1e1b4b" font="800 15px Arial">${i + 1}</text>
    <text class="small" x="${x}" y="${y + 13}" text-anchor="middle">${esc(shortText(step, 14))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderGraph(title: string, axes: any, series: any[]) {
  const xLabel = clean(axes?.x_label) || "x";
  const yLabel = clean(axes?.y_label) || "y";
  const xMax = Number(axes?.x_max) || 100;
  const yMax = Number(axes?.y_max) || 100;

  const ox = 95;
  const oy = 420;
  const w = 640;
  const h = 320;

  const data =
    Array.isArray(series) && series.length
      ? series
      : [
          {
            name: "Trend",
            points: [
              [0, 5],
              [20, 20],
              [40, 55],
              [60, 80],
              [80, 92],
              [100, 96],
            ],
          },
        ];

  let out = `
  <line x1="${ox}" y1="${oy - h}" x2="${ox}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <line x1="${ox}" y1="${oy}" x2="${ox + w}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <text class="small bold" x="${ox + w / 2}" y="${oy + 42}" text-anchor="middle">${esc(xLabel)}</text>
  <text class="small bold" x="28" y="${oy - h / 2}" transform="rotate(-90 28 ${oy - h / 2})" text-anchor="middle">${esc(yLabel)}</text>
  `;

  for (let i = 1; i <= 5; i++) {
    const y = oy - (i / 5) * h;
    out += `<line x1="${ox}" y1="${y}" x2="${ox + w}" y2="${y}" stroke="#e2e8f0"/>`;
  }

  data.slice(0, 2).forEach((s: any, idx: number) => {
    const pts = Array.isArray(s.points) ? s.points : [];
    const color = idx === 0 ? "#7c3aed" : "#06b6d4";

    let d = "";

    pts.forEach((p: any, j: number) => {
      const x = ox + (Number(p[0]) / xMax) * w;
      const y = oy - (Number(p[1]) / yMax) * h;
      d += `${j === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
    });

    out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
    out += `<text class="small bold" x="${ox + w - 120}" y="${105 + idx * 24}" fill="${color}">${esc(s.name || "Trend")}</text>`;
  });

  return svgWrap(title, out);
}

function renderBars(title: string, bars: any[]) {
  const data =
    Array.isArray(bars) && bars.length
      ? bars.slice(0, 8)
      : [
          { label: "A", value: 6 },
          { label: "B", value: 9 },
          { label: "C", value: 4 },
        ];

  const ox = 90;
  const oy = 420;
  const w = 640;
  const h = 320;
  const max = Math.max(...data.map((b) => Number(b.value) || 0), 1);
  const slot = w / data.length;
  const barW = slot * 0.62;

  let out = `
  <line x1="${ox}" y1="${oy - h}" x2="${ox}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  <line x1="${ox}" y1="${oy}" x2="${ox + w}" y2="${oy}" stroke="#111827" stroke-width="3"/>
  `;

  data.forEach((b, i) => {
    const bh = ((Number(b.value) || 0) / max) * (h - 20);
    const x = ox + i * slot + slot * 0.18;
    const y = oy - bh;

    out += `
    <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="7" fill="#7c3aed"/>
    <text class="small bold" x="${x + barW / 2}" y="${y - 8}" text-anchor="middle">${esc(b.value)}</text>
    <text class="small" x="${x + barW / 2}" y="${oy + 22}" text-anchor="middle">${esc(shortText(b.label, 12))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderFormula(title: string, f: any) {
  const expr = clean(f?.expression) || "formula = known values";
  const syms = Array.isArray(f?.symbols) ? f.symbols : [];
  const example = clean(f?.example);

  let out = `
  <rect x="70" y="90" width="660" height="110" rx="22" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>
  <text x="400" y="158" text-anchor="middle" fill="#1e1b4b" font="800 33px Arial">${esc(expr)}</text>
  <text class="text bold" x="90" y="245">Symbols / meanings:</text>
  `;

  const list = syms.length
    ? syms.slice(0, 6)
    : [
        { sym: "value", meaning: "known quantity", unit: "" },
        { sym: "answer", meaning: "what you calculate", unit: "" },
      ];

  list.forEach((s: any, i: number) => {
    out += `<text class="small" x="110" y="${275 + i * 24}">• ${esc(s.sym)} — ${esc(s.meaning)}${s.unit ? ` (${esc(s.unit)})` : ""}</text>`;
  });

  if (example) {
    out += `
    <rect x="455" y="245" width="275" height="120" rx="14" fill="#f8fafc" stroke="#cbd5e1"/>
    <text class="small bold" x="475" y="275">Example:</text>
    <text class="small" x="475" y="302">${esc(shortText(example, 36))}</text>
    `;
  }

  return svgWrap(title, out);
}

function renderTree(title: string, nodes: any[], _edges: any[]) {
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [
      { id: "root", text: "Living organisms" },
      { id: "a", text: "Group A" },
      { id: "b", text: "Group B" },
      { id: "c", text: "Group C" },
    ];
  }

  const root = nodes[0];
  const children = nodes.slice(1, 6);

  let out = `
  <rect x="300" y="95" width="200" height="58" rx="14" class="node"/>
  <text class="text bold" x="400" y="130" text-anchor="middle">${esc(shortText(root.text || root, 24))}</text>
  `;

  const boxW = 130;
  const startX = (800 - children.length * boxW - (children.length - 1) * 18) / 2;

  children.forEach((c, i) => {
    const x = startX + i * (boxW + 18);
    const y = 280;
    out += `
    <line x1="400" y1="153" x2="${x + boxW / 2}" y2="${y}" stroke="#7c3aed" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="${boxW}" height="64" rx="13" class="node"/>
    <text class="small bold" x="${x + boxW / 2}" y="${y + 37}" text-anchor="middle">${esc(shortText(c.text || c, 16))}</text>
    `;
  });

  return svgWrap(title, out);
}

function renderLabelled(title: string, labels: any[]) {
  const safeLabels =
    Array.isArray(labels) && labels.length >= 3
      ? labels.slice(0, 10)
      : [
          { label: "Main part", x: 130, y: 110, target_x: 350, target_y: 230 },
          { label: "Structure", x: 660, y: 115, target_x: 470, target_y: 230 },
          { label: "Function", x: 130, y: 390, target_x: 350, target_y: 320 },
          { label: "Feature", x: 660, y: 390, target_x: 470, target_y: 320 },
        ];

  let out = `
  <ellipse cx="400" cy="275" rx="175" ry="120" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>
  <text class="text bold" x="400" y="280" text-anchor="middle">${esc(shortText(title, 30))}</text>
  `;

  safeLabels.forEach((p) => {
    const x = Number(p.x) || 100;
    const y = Number(p.y) || 100;
    const tx = Number(p.target_x) || 400;
    const ty = Number(p.target_y) || 270;

    out += `
    <line x1="${tx}" y1="${ty}" x2="${x}" y2="${y}" stroke="#7c3aed" stroke-width="2" stroke-dasharray="5 4"/>
    <circle cx="${tx}" cy="${ty}" r="5" fill="#06b6d4"/>
    <rect x="${x - 58}" y="${y - 16}" width="116" height="30" rx="8" fill="#ffffff" stroke="#7c3aed"/>
    <text class="small bold" x="${x}" y="${y + 4}" text-anchor="middle">${esc(shortText(p.label, 16))}</text>
    `;
  });

  return svgWrap(title, out);
}

function matchKnownTemplate(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
}): Omit<VisualResult, "provider"> | null {
  const t = `${args.prompt} ${args.subtopic || ""} ${args.topic || ""} ${args.subject || ""}`.toLowerCase();

  if (
    t.includes("vertebrate") ||
    t.includes("mammals") ||
    t.includes("birds") ||
    t.includes("reptiles") ||
    t.includes("amphibians") ||
    t.includes("fish")
  ) {
    return templateVertebrateClassification();
  }

  if (
    t.includes("characteristics of living organisms") ||
    t.includes("mrs gren") ||
    t.includes("movement respiration sensitivity growth reproduction excretion nutrition")
  ) {
    return templateMrsGren();
  }

  if (t.includes("plant groups") || t.includes("angiosperm") || t.includes("gymnosperm") || t.includes("fern")) {
    return templatePlantGroups();
  }

  if (t.includes("five kingdoms") || t.includes("kingdom classification") || t.includes("kingdoms of living things")) {
    return templateFiveKingdoms();
  }

  if (t.includes("dialysis") && t.includes("transplant")) {
    return templateDialysisVsTransplant();
  }

  if (t.includes("kidney transplant")) {
    return templateKidneyTransplantFlow();
  }

  if (t.includes("rate of reaction") || t.includes("temperature affects rate")) {
    return templateRateTemperatureGraph();
  }

  if (t.includes("animal cell")) return templateAnimalCell();
  if (t.includes("plant cell")) return templatePlantCell();
  if (t.includes("food chain")) return templateFoodChain();
  if (t.includes("simple circuit") || t.includes("series circuit")) return templateSimpleCircuit();

  return null;
}

function templateVertebrateClassification() {
  return {
    title: "Vertebrate classification",
    description: "Comparison of the five vertebrate classes.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Vertebrate classification", [
      ["Class", "Body covering", "Reproduction", "Respiration", "Body temp."],
      ["Fish", "Scales", "Eggs in water", "Gills", "Variable"],
      ["Amphibians", "Moist skin", "Eggs in water", "Lungs/skin", "Variable"],
      ["Reptiles", "Dry scales", "Eggs on land", "Lungs", "Variable"],
      ["Birds", "Feathers", "Eggs with shells", "Lungs", "Constant"],
      ["Mammals", "Hair/fur", "Live young mostly", "Lungs", "Constant"],
    ]),
  };
}

function templateMrsGren() {
  return {
    title: "Characteristics of living organisms",
    description: "MRS GREN checklist for living organisms.",
    visualType: "checklist",
    labels: [],
    svgCode: renderTable("Characteristics of living organisms", [
      ["Characteristic", "Meaning", "Example"],
      ["Movement", "Change position", "Roots grow downwards"],
      ["Respiration", "Release energy", "Glucose broken down"],
      ["Sensitivity", "Respond to stimuli", "Plant bends to light"],
      ["Growth", "Increase in size", "Seedling grows"],
      ["Reproduction", "Make offspring", "Seeds / young"],
      ["Excretion", "Remove waste", "CO₂ / urea"],
      ["Nutrition", "Obtain food", "Photosynthesis / feeding"],
    ]),
  };
}

function templatePlantGroups() {
  return {
    title: "Major plant groups",
    description: "Comparison of common plant groups.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Major plant groups", [
      ["Group", "Reproduction", "Seeds", "Flowers/cones", "Example"],
      ["Angiosperms", "Seeds", "Present", "Flowers", "Maize / rose"],
      ["Gymnosperms", "Seeds", "Present", "Cones", "Pine"],
      ["Ferns", "Spores", "Absent", "No flowers", "Fern"],
      ["Mosses", "Spores", "Absent", "No flowers", "Moss"],
    ]),
  };
}

function templateFiveKingdoms() {
  return {
    title: "Five kingdoms",
    description: "Features used to classify organisms into kingdoms.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Five kingdoms", [
      ["Kingdom", "Cell type", "Cell wall", "Nutrition", "Example"],
      ["Animals", "Multicellular", "Absent", "Feed on organisms", "Human"],
      ["Plants", "Multicellular", "Cellulose", "Photosynthesis", "Maize"],
      ["Fungi", "Mostly multicellular", "Chitin", "Saprotrophic", "Mushroom"],
      ["Protoctists", "Mostly unicellular", "Variable", "Varies", "Amoeba"],
      ["Prokaryotes", "Unicellular", "Present", "Varies", "Bacteria"],
    ]),
  };
}

function templateDialysisVsTransplant() {
  return {
    title: "Dialysis vs kidney transplant",
    description: "Comparison of two treatments for kidney failure.",
    visualType: "comparison",
    labels: [],
    svgCode: renderTable("Dialysis vs transplant", [
      ["Feature", "Dialysis", "Kidney transplant"],
      ["What it does", "Filters blood regularly", "Replaces failed kidney"],
      ["Advantage", "No surgery needed at first", "More normal lifestyle"],
      ["Disadvantage", "Time-consuming", "Risk of rejection"],
      ["Need", "Repeated sessions", "Donor + immunosuppressants"],
    ]),
  };
}

function templateKidneyTransplantFlow() {
  return {
    title: "Kidney transplant process",
    description: "Main steps in a kidney transplant.",
    visualType: "flowchart",
    labels: [],
    svgCode: renderFlow(
      "Kidney transplant process",
      [
        { text: "Kidney failure" },
        { text: "Donor match" },
        { text: "Surgery" },
        { text: "New kidney works" },
        { text: "Anti-rejection drugs" },
      ],
      [],
    ),
  };
}

function templateRateTemperatureGraph() {
  return {
    title: "Temperature and rate of reaction",
    description: "Rate usually increases as temperature rises.",
    visualType: "graph",
    labels: [],
    svgCode: renderGraph(
      "Temperature and rate of reaction",
      {
        x_label: "Temperature (°C)",
        y_label: "Rate of reaction",
        x_max: 100,
        y_max: 100,
      },
      [
        {
          name: "Rate",
          points: [
            [0, 5],
            [20, 22],
            [40, 50],
            [60, 75],
            [80, 90],
            [100, 98],
          ],
        },
      ],
    ),
  };
}

function templateAnimalCell() {
  return {
    title: "Animal cell",
    description: "Labelled animal cell with key organelles.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Animal cell", [
      { label: "Cell membrane", x: 135, y: 100, target_x: 310, target_y: 220 },
      { label: "Cytoplasm", x: 135, y: 250, target_x: 380, target_y: 285 },
      { label: "Nucleus", x: 135, y: 395, target_x: 410, target_y: 275 },
      { label: "Mitochondrion", x: 665, y: 130, target_x: 490, target_y: 235 },
      { label: "Ribosomes", x: 665, y: 330, target_x: 455, target_y: 325 },
    ]),
  };
}

function templatePlantCell() {
  return {
    title: "Plant cell",
    description: "Labelled plant cell with key organelles.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Plant cell", [
      { label: "Cell wall", x: 130, y: 100, target_x: 290, target_y: 210 },
      { label: "Cell membrane", x: 130, y: 220, target_x: 315, target_y: 230 },
      { label: "Vacuole", x: 665, y: 150, target_x: 460, target_y: 260 },
      { label: "Chloroplast", x: 665, y: 295, target_x: 465, target_y: 335 },
      { label: "Nucleus", x: 130, y: 390, target_x: 390, target_y: 270 },
    ]),
  };
}

function templateFoodChain() {
  return {
    title: "Food chain",
    description: "Example showing energy flow.",
    visualType: "flowchart",
    labels: [],
    svgCode: renderFlow(
      "Food chain",
      [{ text: "Grass" }, { text: "Grasshopper" }, { text: "Frog" }, { text: "Snake" }],
      [],
    ),
  };
}

function templateSimpleCircuit() {
  return {
    title: "Simple circuit",
    description: "A simple series circuit.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled("Simple circuit", [
      { label: "Cell", x: 140, y: 110, target_x: 330, target_y: 245 },
      { label: "Switch", x: 650, y: 110, target_x: 470, target_y: 245 },
      { label: "Bulb", x: 140, y: 380, target_x: 330, target_y: 315 },
      { label: "Wires", x: 650, y: 380, target_x: 470, target_y: 315 },
    ]),
  };
}

function smartFallback(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  kind: VisualKind;
}): Omit<VisualResult, "provider"> {
  const title = args.subtopic || args.topic || "Study visual";

  if (args.kind === "table" || args.kind === "comparison" || args.kind === "checklist") {
    return {
      title,
      description: "Fallback comparison visual.",
      visualType: "comparison",
      labels: [],
      svgCode: renderTable(title, [
        ["Feature", "Meaning", "Exam link"],
        ["Key idea", "Main concept", "Use correct keywords"],
        ["Example", "Relevant example", "Link to question"],
        ["Common mistake", "Vague answer", "Be specific"],
      ]),
    };
  }

  if (args.kind === "flowchart" || args.kind === "process") {
    return {
      title,
      description: "Fallback process visual.",
      visualType: "flowchart",
      labels: [],
      svgCode: renderFlow(title, [{ text: "Start" }, { text: "Key step" }, { text: "Effect" }, { text: "Result" }], []),
    };
  }

  if (args.kind === "graph") {
    return {
      title,
      description: "Fallback graph visual.",
      visualType: "graph",
      labels: [],
      svgCode: renderGraph(title, {}, []),
    };
  }

  if (args.kind === "formula") {
    return {
      title,
      description: "Fallback formula card.",
      visualType: "formula",
      labels: [],
      svgCode: renderFormula(title, {}),
    };
  }

  return {
    title,
    description: "Fallback labelled visual.",
    visualType: "labelled_diagram",
    labels: [],
    svgCode: renderLabelled(title, []),
  };
}
