/// <reference lib="deno.ns" />
// Z-Scribe Visual Engine v2
// Flow: classify visual_type → structured JSON spec → deterministic SVG render → validate → retry → smart template fallback.
// Templates ensure diagrams ALWAYS look textbook-quality, even when AI is unavailable.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type VisualKind =
  | "labelled_diagram" | "diagram" | "table" | "comparison"
  | "flowchart" | "process" | "cycle" | "graph" | "bar_chart"
  | "formula" | "classification_tree" | "auto";

const ALLOWED: VisualKind[] = [
  "labelled_diagram","diagram","table","comparison","flowchart","process",
  "cycle","graph","bar_chart","formula","classification_tree","auto",
];

const clean = (v: unknown) => String(v || "").trim();
const asKind = (v: unknown): VisualKind => {
  const x = clean(v).toLowerCase() as VisualKind;
  return ALLOWED.includes(x) ? x : "auto";
};

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userErr } = await authClient.auth.getUser();
    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(supabaseUrl, serviceKey);
    const userEmail = user.email?.toLowerCase() || "";

    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
    const roleSet = new Set((roles || []).map((r: any) => r.role));
    const isAdmin = userEmail === "saggyphiri@outlook.com" ||
      roleSet.has("admin") || roleSet.has("super_admin") ||
      roleSet.has("content_editor") || roleSet.has("visuals_editor");
    if (!isAdmin) return json({ error: "Forbidden" }, 403);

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

    const normalized = `${subject||""}|${topic||""}|${subtopic||""}|${requestedKind}|${prompt}`.toLowerCase();
    const hash = await sha256(normalized);

    if (!forceRegenerate) {
      const { data: cached } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash).maybeSingle();
      if (cached?.image_url && cached?.svg_code) {
        return json({
          imageUrl: cached.image_url, svgCode: cached.svg_code, cached: true,
          provider: cached.provider || "cache",
          title: cached.title || (subtopic || topic || "Diagram"),
          description: cached.description || "",
          visualType: cached.visual_type || requestedKind,
          labels: cached.labels || [],
        });
      }
    }

    // Step A: classify (use AI for nuance; cheap classifier prompt)
    const kind = requestedKind === "auto"
      ? await classifyKind({ prompt, subject, topic, subtopic, userId: user.id })
      : requestedKind;

    // Step B+C+D: spec → render → validate (with retry)
    let result = await buildBestVisual({ prompt, subject, topic, subtopic, kind, userId: user.id });

    // Persist
    const imageUrl = await uploadSvg(supabase, result.svgCode, `${hash}${forceRegenerate ? `-${Date.now()}` : ""}`);
    const finalProvider = result.provider;

    await supabase.from("diagram_images").upsert({
      prompt_hash: hash, prompt,
      image_url: imageUrl, svg_code: result.svgCode, provider: finalProvider,
      title: result.title, description: result.description,
      visual_type: result.visualType, labels: result.labels,
      subject, topic, subtopic, created_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "prompt_hash" });

    if (saveToVisuals && subject && topic && subtopic) {
      await supabase.from("zscribe_visuals").insert({
        subject, topic, subtopic,
        visual_type: result.visualType,
        title: result.title, description: result.description,
        svg_code: result.svgCode, image_url: imageUrl, labels: result.labels,
        status: "needs_review", created_by: user.id,
        updated_at: new Date().toISOString(),
      });
    }

    return json({
      imageUrl, svgCode: result.svgCode, cached: false,
      provider: finalProvider, title: result.title,
      description: result.description, visualType: result.visualType,
      labels: result.labels,
    });
  } catch (e) {
    console.error("generate-diagram error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown" }, 500);
  }
});

// ==================== STEP A: classify ====================
async function classifyKind(args: {
  prompt: string; subject: string|null; topic: string|null; subtopic: string|null; userId: string;
}): Promise<VisualKind> {
  const text = `${args.prompt} ${args.subtopic||""} ${args.topic||""}`.toLowerCase();
  // Heuristics first (cheap, accurate)
  if (/\b(compare|vs|versus|advantage|disadvantage|pros? and cons)\b/.test(text)) return "comparison";
  if (/\b(formula|equation|=|calculate)\b/.test(text)) return "formula";
  if (/\b(cycle|water cycle|carbon cycle|nitrogen cycle|life cycle)\b/.test(text)) return "cycle";
  if (/\b(food chain|food web|classification|kingdom|phyla|taxonomy|family tree)\b/.test(text)) {
    return /food (chain|web)/.test(text) ? "flowchart" : "classification_tree";
  }
  if (/\b(graph|axis|plot|line graph|trend)\b/.test(text)) return "graph";
  if (/\b(bar chart|histogram)\b/.test(text)) return "bar_chart";
  if (/\b(flow|process|steps|stages|procedure|method|electrolysis|setup|apparatus)\b/.test(text)) return "flowchart";
  if (/\b(table|properties)\b/.test(text)) return "table";
  if (/\b(cell|leaf|nephron|heart|lung|alveol|flower|xylem|phloem|atom|molecule|circuit|ray diagram|eye|ear)\b/.test(text)) return "labelled_diagram";
  return "labelled_diagram";
}

// ==================== STEP B/C/D: spec → render → validate ====================
async function buildBestVisual(args: {
  prompt: string; subject: string|null; topic: string|null; subtopic: string|null;
  kind: VisualKind; userId: string;
}) {
  // 1. Try template-first for well-known subjects (fast, accurate, exam-safe)
  const tpl = matchKnownTemplate(args);
  if (tpl) return { ...tpl, provider: "template" };

  // 2. Ask AI for structured spec (NOT raw SVG)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const stricter = attempt > 0;
      const out = await callWithFallback(
        [
          { role: "system", content: "You are Z-Scribe Visual Engine. Reply with VALID JSON only. No markdown fences." },
          { role: "user", content: buildSpecPrompt(args, stricter) },
        ],
        { functionName: "generate-diagram", userId: args.userId },
      );
      const provider = out.provider || "ai";
      const spec = safeJson(out.text);
      const rendered = renderFromSpec(spec, args);
      const issue = validateSvg(rendered.svgCode, spec);
      if (issue) {
        if (attempt === 0) continue; // retry once
        // give up on AI, fall through to fallback
      } else {
        return { ...rendered, provider };
      }
    } catch (e) {
      if (isCreditsExhaustedError(e)) break;
      console.warn("AI spec attempt failed:", e instanceof Error ? e.message : e);
    }
  }
  // 3. Smart fallback (always usable)
  return { ...smartFallback(args), provider: "smart-fallback" };
}

function buildSpecPrompt(args: {
  prompt: string; subject: string|null; topic: string|null; subtopic: string|null; kind: VisualKind;
}, stricter: boolean) {
  return `Generate a STRUCTURED SPEC for an LGCSE educational visual. DO NOT output raw SVG.
Subject: ${args.subject||"n/a"} | Topic: ${args.topic||"n/a"} | Subtopic: ${args.subtopic||"n/a"}
Visual type: ${args.kind}
Request: ${args.prompt}

Return JSON ONLY in this shape (omit fields not used by the chosen visual_type):
{
  "visual_type": "${args.kind}",
  "title": "short student title",
  "caption": "1 sentence caption",
  "labels": [{"label":"Cell wall","x":120,"y":80,"target_x":200,"target_y":140}],
  "nodes": [{"id":"n1","text":"Producer: Grass"},{"id":"n2","text":"Primary: Rabbit"}],
  "edges": [{"from":"n1","to":"n2","label":"eaten by"}],
  "rows": [["Feature","Plant cell","Animal cell"],["Cell wall","Present","Absent"]],
  "axes": {"x_label":"Time (s)","y_label":"Distance (m)","x_max":10,"y_max":100},
  "series": [{"name":"Object A","points":[[0,0],[1,5],[2,20]]}],
  "bars": [{"label":"Iron","value":7.8},{"label":"Aluminium","value":2.7}],
  "formula": {"expression":"v = u + at","symbols":[{"sym":"v","meaning":"final velocity","unit":"m/s"}],"example":"u=2, a=3, t=4 → v=14"}
}

Hard rules:
- Use SYLLABUS-ACCURATE LGCSE/Cambridge IGCSE facts. NEVER invent biology (e.g. do NOT claim centrioles exist in plant cells).
- 4-10 labels for labelled_diagram. Coordinates inside 800x500 viewBox. Labels readable on mobile.
- For comparison tables: header row first, 3-5 columns, 3-6 data rows.
- For flowchart/process: 3-6 nodes, ordered. For cycle: 4-8 nodes forming a loop.
- For graph: realistic axes, sensible numeric range, 1-3 series.
- Keep text concise. No prose blocks.${stricter ? "\nSTRICT MODE: previous output was too sparse. Provide AT LEAST 5 labels/rows/nodes." : ""}`;
}

function safeJson(text: string): any {
  if (!text) return {};
  const stripped = text.replace(/```json\s*|\s*```/g, "").trim();
  try { return JSON.parse(stripped); } catch {}
  const m = stripped.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return {};
}

// ==================== STEP C: deterministic renderers ====================
function renderFromSpec(spec: any, args: { kind: VisualKind; subtopic: string|null; topic: string|null; prompt: string; }) {
  const title = clean(spec?.title) || args.subtopic || args.topic || "Diagram";
  const description = clean(spec?.caption) || `Educational ${args.kind} visual.`;
  const kind = (spec?.visual_type as VisualKind) || args.kind;
  let svgCode = "";
  let labels: any[] = Array.isArray(spec?.labels) ? spec.labels : [];

  switch (kind) {
    case "table":
    case "comparison":
      svgCode = renderTable(title, spec?.rows || []);
      break;
    case "flowchart":
    case "process":
      svgCode = renderFlow(title, spec?.nodes || [], spec?.edges || []);
      break;
    case "cycle":
      svgCode = renderCycle(title, (spec?.nodes || []).map((n: any) => clean(n.text || n)));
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
  return { svgCode: sanitizeSvg(svgCode), title, description, visualType: kind, labels };
}

// ==================== STEP D: validation ====================
function validateSvg(svg: string, spec: any): string | null {
  if (!svg || !svg.includes("<svg") || !svg.includes("</svg>")) return "missing svg";
  if (!/viewBox=/.test(svg)) return "no viewBox";
  const inner = svg.replace(/<svg[^>]*>/i, "").replace(/<\/svg>\s*$/i, "");
  if (inner.length < 200) return "svg too sparse";
  const textCount = (svg.match(/<text/g) || []).length;
  if (textCount < 3) return "not enough labels";
  return null;
}

function sanitizeSvg(svg: string): string {
  let s = svg.trim();
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/viewBox=/.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 800 500"');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "");
  s = s.replace(/javascript\s*:/gi, "");
  return s;
}

async function uploadSvg(supabase: any, svg: string, hash: string): Promise<string> {
  const path = `generated/${hash}.svg`;
  const bytes = new TextEncoder().encode(svg);
  const { error } = await supabase.storage.from("diagram-images")
    .upload(path, bytes, { contentType: "image/svg+xml", upsert: true });
  if (error) throw new Error(`SVG upload failed: ${error.message}`);
  const { data } = supabase.storage.from("diagram-images").getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("No public URL");
  return data.publicUrl;
}

// ==================== COMMON STYLES ====================
const SVG_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">`;
const STYLE = `<defs><style>
  .bg{fill:#ffffff} .h{fill:#1e1b4b;font:700 22px sans-serif}
  .t{fill:#1f2937;font:14px sans-serif} .s{fill:#475569;font:12px sans-serif}
  .lead{stroke:#8b5cf6;stroke-width:1.5;stroke-dasharray:4 3;fill:none}
  .node{fill:#f5f3ff;stroke:#8b5cf6;stroke-width:2}
  .arrow{stroke:#8b5cf6;stroke-width:2;fill:none;marker-end:url(#a)}
  .cap{fill:#64748b;font:italic 12px sans-serif}
</style><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8b5cf6"/></marker></defs><rect class="bg" width="800" height="500"/>`;
const esc = (s: string) => String(s ?? "").replace(/[<>&"']/g, c => ({ "<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;" }[c] as string));

// ==================== RENDERERS ====================
function renderTable(title: string, rows: any[][]) {
  if (!Array.isArray(rows) || rows.length < 2) rows = [["Feature","Option A","Option B"],["Definition","—","—"]];
  const cols = rows[0].length;
  const headers = rows[0]; const body = rows.slice(1);
  const colW = 720 / cols;
  const rowH = Math.min(46, 360 / (body.length + 1));
  const x0 = 40, y0 = 80;
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<rect x="${x0}" y="${y0}" width="${colW*cols}" height="${rowH*(body.length+1)}" fill="#ffffff" stroke="#8b5cf6" stroke-width="2" rx="10"/>`;
  out += `<rect x="${x0}" y="${y0}" width="${colW*cols}" height="${rowH}" fill="#ede9fe"/>`;
  headers.forEach((h: string, i: number) =>
    out += `<text class="t" font-weight="700" x="${x0+i*colW+12}" y="${y0+rowH*0.65}">${esc(String(h).slice(0,28))}</text>`);
  body.forEach((r, ri) => {
    const y = y0 + rowH * (ri + 1);
    out += `<line x1="${x0}" y1="${y}" x2="${x0+colW*cols}" y2="${y}" stroke="#c4b5fd"/>`;
    r.forEach((cell: any, ci: number) =>
      out += `<text class="s" x="${x0+ci*colW+12}" y="${y+rowH*0.65}">${esc(String(cell).slice(0,32))}</text>`);
  });
  for (let i = 1; i < cols; i++) {
    out += `<line x1="${x0+i*colW}" y1="${y0}" x2="${x0+i*colW}" y2="${y0+rowH*(body.length+1)}" stroke="#c4b5fd"/>`;
  }
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderFlow(title: string, nodes: any[], edges: any[]) {
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [{id:"a",text:"Step 1"},{id:"b",text:"Step 2"},{id:"c",text:"Step 3"},{id:"d",text:"Result"}];
    edges = [{from:"a",to:"b"},{from:"b",to:"c"},{from:"c",to:"d"}];
  }
  const n = Math.min(nodes.length, 6);
  const w = 130, h = 80, gap = (760 - n*w) / Math.max(1, n-1);
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  const positions: Record<string,{x:number;y:number}> = {};
  for (let i = 0; i < n; i++) {
    const x = 40 + i*(w+gap), y = 180;
    positions[nodes[i].id || `n${i}`] = { x: x+w/2, y: y+h/2 };
    out += `<rect class="node" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/>`;
    const txt = esc(clean(nodes[i].text || nodes[i]) || `Step ${i+1}`);
    const line1 = txt.slice(0, 16), line2 = txt.slice(16, 32);
    out += `<text class="t" font-weight="700" x="${x+w/2}" y="${y+h/2-2}" text-anchor="middle">${line1}</text>`;
    if (line2) out += `<text class="s" x="${x+w/2}" y="${y+h/2+16}" text-anchor="middle">${line2}</text>`;
    if (i < n - 1) {
      const ax = x+w, ax2 = x+w+gap;
      out += `<path class="arrow" d="M ${ax} ${y+h/2} L ${ax2} ${y+h/2}"/>`;
    }
  }
  (edges || []).slice(0, 6).forEach((e: any) => {
    if (e.label) {
      const a = positions[e.from], b = positions[e.to];
      if (a && b) out += `<text class="cap" x="${(a.x+b.x)/2}" y="${a.y-12}" text-anchor="middle">${esc(e.label)}</text>`;
    }
  });
  out += `<text class="cap" x="400" y="380" text-anchor="middle">${esc(`${n}-step process`)}</text>`;
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderCycle(title: string, steps: string[]) {
  if (!steps?.length) steps = ["Stage 1","Stage 2","Stage 3","Stage 4"];
  const n = Math.min(steps.length, 8);
  const cx = 400, cy = 280, r = 150;
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="6 6"/>`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    out += `<circle cx="${x}" cy="${y}" r="38" class="node"/>`;
    out += `<text x="${x}" y="${y-3}" text-anchor="middle" font="700 13px sans-serif" fill="#1e1b4b">${i+1}</text>`;
    out += `<text x="${x}" y="${y+14}" text-anchor="middle" class="s">${esc(String(steps[i]).slice(0,12))}</text>`;
    // arrow to next
    const an = ((i+1)/n) * Math.PI * 2 - Math.PI / 2;
    const x2 = cx + Math.cos(an) * r, y2 = cy + Math.sin(an) * r;
    const mx = (x + x2) / 2, my = (y + y2) / 2;
    out += `<path class="arrow" d="M ${x} ${y} Q ${mx + (cx-mx)*0.1} ${my + (cy-my)*0.1} ${x2} ${y2}"/>`;
  }
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderGraph(title: string, axes: any, series: any[]) {
  const xLabel = clean(axes?.x_label) || "x";
  const yLabel = clean(axes?.y_label) || "y";
  const xMax = Number(axes?.x_max) || 10;
  const yMax = Number(axes?.y_max) || 100;
  const ox = 90, oy = 420, w = 660, h = 340;
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<line x1="${ox}" y1="${oy-h}" x2="${ox}" y2="${oy}" stroke="#1e1b4b" stroke-width="2"/>`;
  out += `<line x1="${ox}" y1="${oy}" x2="${ox+w}" y2="${oy}" stroke="#1e1b4b" stroke-width="2"/>`;
  out += `<text class="s" x="${ox-12}" y="${oy-h+4}" text-anchor="end">${esc(yLabel)}</text>`;
  out += `<text class="s" x="${ox+w+4}" y="${oy+18}">${esc(xLabel)}</text>`;
  // gridlines & ticks
  for (let i = 1; i <= 5; i++) {
    const y = oy - (i/5)*h;
    out += `<line x1="${ox}" y1="${y}" x2="${ox+w}" y2="${y}" stroke="#e2e8f0"/>`;
    out += `<text class="s" x="${ox-6}" y="${y+4}" text-anchor="end">${Math.round((yMax/5)*i)}</text>`;
  }
  for (let i = 1; i <= 5; i++) {
    const x = ox + (i/5)*w;
    out += `<line x1="${x}" y1="${oy}" x2="${x}" y2="${oy+5}" stroke="#1e1b4b"/>`;
    out += `<text class="s" x="${x}" y="${oy+18}" text-anchor="middle">${Math.round((xMax/5)*i)}</text>`;
  }
  const palette = ["#06b6d4","#8b5cf6","#f59e0b","#10b981"];
  const list = (Array.isArray(series) && series.length) ? series : [{ name: "Trend", points: Array.from({length: 11}, (_, i) => [i, Math.round((i/10) * yMax)]) }];
  list.slice(0, 4).forEach((s: any, idx: number) => {
    const pts = Array.isArray(s.points) ? s.points : [];
    if (!pts.length) return;
    let d = "";
    pts.forEach((p: any, j: number) => {
      const x = ox + (Number(p[0])/xMax) * w;
      const y = oy - (Number(p[1])/yMax) * h;
      d += `${j===0?"M":"L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
    });
    out += `<path d="${d}" fill="none" stroke="${palette[idx]}" stroke-width="3"/>`;
    out += `<rect x="${600 - idx*0}" y="${80 + idx*22}" width="14" height="14" fill="${palette[idx]}"/>`;
    out += `<text class="s" x="${620}" y="${92 + idx*22}">${esc(s.name || `Series ${idx+1}`)}</text>`;
  });
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderBars(title: string, bars: any[]) {
  const list = (Array.isArray(bars) && bars.length) ? bars : [{label:"A",value:5},{label:"B",value:8},{label:"C",value:3}];
  const ox = 90, oy = 420, w = 660, h = 340;
  const max = Math.max(...list.map(b => Number(b.value)||0), 1);
  const bw = w / list.length * 0.7;
  const gap = w / list.length * 0.3;
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<line x1="${ox}" y1="${oy-h}" x2="${ox}" y2="${oy}" stroke="#1e1b4b" stroke-width="2"/>`;
  out += `<line x1="${ox}" y1="${oy}" x2="${ox+w}" y2="${oy}" stroke="#1e1b4b" stroke-width="2"/>`;
  list.forEach((b, i) => {
    const bh = (Number(b.value)/max) * (h-20);
    const x = ox + i * (bw + gap) + gap/2;
    const y = oy - bh;
    out += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="#8b5cf6" rx="4"/>`;
    out += `<text class="t" x="${x+bw/2}" y="${y-6}" text-anchor="middle" font-weight="700">${esc(String(b.value))}</text>`;
    out += `<text class="s" x="${x+bw/2}" y="${oy+18}" text-anchor="middle">${esc(String(b.label).slice(0,14))}</text>`;
  });
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderFormula(title: string, f: any) {
  const expr = clean(f?.expression) || "y = mx + c";
  const syms: any[] = Array.isArray(f?.symbols) ? f.symbols : [];
  const example = clean(f?.example) || "";
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<rect x="80" y="80" width="640" height="120" rx="18" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/>`;
  out += `<text x="400" y="160" text-anchor="middle" fill="#1e1b4b" font="700 34px serif">${esc(expr)}</text>`;
  out += `<text class="t" font-weight="700" x="100" y="240">Where:</text>`;
  (syms.length ? syms : [{sym:"y",meaning:"output"},{sym:"x",meaning:"input"}]).slice(0,6).forEach((s, i) =>
    out += `<text class="s" x="120" y="${268 + i*22}">• ${esc(s.sym)} — ${esc(s.meaning)}${s.unit ? ` (${esc(s.unit)})` : ""}</text>`);
  if (example) {
    out += `<rect x="440" y="240" width="280" height="160" rx="12" fill="#f5f3ff" stroke="#c4b5fd"/>`;
    out += `<text class="t" font-weight="700" x="460" y="270">Worked example:</text>`;
    example.match(/.{1,32}/g)?.slice(0, 5).forEach((line, i) =>
      out += `<text class="s" x="460" y="${294 + i*20}">${esc(line)}</text>`);
  }
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderTree(title: string, nodes: any[], edges: any[]) {
  // Simple 2-level classification tree
  if (!Array.isArray(nodes) || nodes.length < 2) {
    nodes = [{id:"r",text:"Root"},{id:"a",text:"Branch A"},{id:"b",text:"Branch B"},{id:"c",text:"Branch C"}];
    edges = [{from:"r",to:"a"},{from:"r",to:"b"},{from:"r",to:"c"}];
  }
  const root = nodes[0];
  const children = nodes.slice(1, 6);
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<rect x="320" y="100" width="160" height="60" rx="12" class="node"/>`;
  out += `<text class="t" font-weight="700" x="400" y="135" text-anchor="middle">${esc(clean(root.text || root))}</text>`;
  const w = 130, total = children.length * (w + 20), startX = (800 - total) / 2;
  children.forEach((c, i) => {
    const x = startX + i * (w + 20), y = 280;
    out += `<rect x="${x}" y="${y}" width="${w}" height="60" rx="12" class="node"/>`;
    const txt = esc(clean(c.text || c));
    out += `<text class="t" x="${x+w/2}" y="${y+34}" text-anchor="middle">${txt.slice(0, 16)}</text>`;
    out += `<path class="arrow" d="M 400 160 L ${x+w/2} ${y}"/>`;
  });
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

function renderLabelled(title: string, labels: any[]) {
  const items = (Array.isArray(labels) && labels.length ? labels : [
    {label:"Part A",x:200,y:140,target_x:340,target_y:240},
    {label:"Part B",x:600,y:140,target_x:460,target_y:240},
    {label:"Part C",x:200,y:380,target_x:340,target_y:320},
    {label:"Part D",x:600,y:380,target_x:460,target_y:320},
  ]).slice(0, 10);
  let out = `<text class="h" x="40" y="50">${esc(title)}</text>`;
  out += `<ellipse cx="400" cy="280" rx="180" ry="130" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/>`;
  out += `<text x="400" y="284" text-anchor="middle" class="t" font-weight="700">${esc(title.slice(0,28))}</text>`;
  items.forEach(p => {
    const tx = Number(p.target_x ?? 400), ty = Number(p.target_y ?? 280);
    const x = Number(p.x), y = Number(p.y);
    out += `<path class="lead" d="M ${tx} ${ty} L ${x} ${y}"/>`;
    out += `<circle cx="${tx}" cy="${ty}" r="4" fill="#06b6d4"/>`;
    out += `<rect x="${x-50}" y="${y-14}" width="100" height="24" rx="6" fill="#ffffff" stroke="#8b5cf6"/>`;
    out += `<text class="s" x="${x}" y="${y+3}" text-anchor="middle" font-weight="600">${esc(String(p.label).slice(0,16))}</text>`;
  });
  return `${SVG_OPEN}${STYLE}${out}</svg>`;
}

// ==================== Known templates (syllabus-safe) ====================
function matchKnownTemplate(args: { prompt: string; subtopic: string|null; topic: string|null; kind: VisualKind; }) {
  const t = `${args.prompt} ${args.subtopic||""} ${args.topic||""}`.toLowerCase();
  if (/\banimal cell\b/.test(t)) return tplAnimalCell();
  if (/\bplant cell\b/.test(t)) return tplPlantCell();
  if (/\bfood chain\b/.test(t)) return tplFoodChain();
  if (/\bsimple circuit|series circuit\b/.test(t)) return tplSimpleCircuit();
  if (/\bwater cycle\b/.test(t)) return tplWaterCycle();
  return null;
}

function tplAnimalCell() {
  const labels = [
    {label:"Cell membrane",x:120,y:90,target_x:320,target_y:200},
    {label:"Cytoplasm",x:120,y:280,target_x:380,target_y:280},
    {label:"Nucleus",x:120,y:430,target_x:400,target_y:280},
    {label:"Mitochondrion",x:680,y:120,target_x:480,target_y:230},
    {label:"Ribosomes",x:680,y:280,target_x:460,target_y:300},
    {label:"Vesicle",x:680,y:430,target_x:440,target_y:330},
  ];
  let out = `<text class="h" x="40" y="50">Animal cell</text>`;
  out += `<ellipse cx="400" cy="280" rx="180" ry="120" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>`;
  out += `<circle cx="400" cy="280" r="46" fill="#fde68a" stroke="#b45309" stroke-width="2"/>`;
  out += `<circle cx="400" cy="280" r="16" fill="#92400e"/>`;
  // mitochondrion
  out += `<ellipse cx="480" cy="230" rx="24" ry="10" fill="#fca5a5" stroke="#b91c1c"/>`;
  // ribosomes
  for (let i = 0; i < 6; i++) {
    const x = 340 + i*22, y = 320 + (i%2)*8;
    out += `<circle cx="${x}" cy="${y}" r="3" fill="#7c2d12"/>`;
  }
  // vesicle
  out += `<circle cx="440" cy="330" r="14" fill="#fff" stroke="#b45309"/>`;
  labels.forEach(p => {
    out += `<path class="lead" d="M ${p.target_x} ${p.target_y} L ${p.x} ${p.y}"/>`;
    out += `<rect x="${p.x-58}" y="${p.y-14}" width="116" height="24" rx="6" fill="#fff" stroke="#8b5cf6"/>`;
    out += `<text class="s" x="${p.x}" y="${p.y+3}" text-anchor="middle" font-weight="700">${esc(p.label)}</text>`;
  });
  out += `<text class="cap" x="400" y="470" text-anchor="middle">Typical animal cell — LGCSE syllabus organelles</text>`;
  return { svgCode: `${SVG_OPEN}${STYLE}${out}</svg>`, title: "Animal cell", description: "Labelled animal cell with key organelles.", visualType: "labelled_diagram", labels };
}

function tplPlantCell() {
  const labels = [
    {label:"Cell wall",x:120,y:80,target_x:240,target_y:170},
    {label:"Cell membrane",x:120,y:200,target_x:260,target_y:200},
    {label:"Chloroplast",x:120,y:340,target_x:340,target_y:340},
    {label:"Vacuole",x:680,y:280,target_x:480,target_y:280},
    {label:"Nucleus",x:680,y:120,target_x:430,target_y:200},
    {label:"Cytoplasm",x:680,y:420,target_x:430,target_y:360},
  ];
  let out = `<text class="h" x="40" y="50">Plant cell</text>`;
  // rectangular wall
  out += `<rect x="230" y="150" width="320" height="220" fill="#bbf7d0" stroke="#166534" stroke-width="4" rx="8"/>`;
  out += `<rect x="240" y="160" width="300" height="200" fill="#dcfce7" stroke="#22c55e" stroke-width="2" rx="6"/>`;
  // vacuole big
  out += `<rect x="290" y="200" width="220" height="140" fill="#dbeafe" stroke="#2563eb" stroke-width="2" rx="14"/>`;
  // nucleus
  out += `<circle cx="430" cy="200" r="22" fill="#fde68a" stroke="#b45309"/>`;
  // chloroplasts
  [[340,340],[400,340],[460,340]].forEach(([cx,cy]) =>
    out += `<ellipse cx="${cx}" cy="${cy}" rx="18" ry="10" fill="#16a34a" stroke="#14532d"/>`);
  labels.forEach(p => {
    out += `<path class="lead" d="M ${p.target_x} ${p.target_y} L ${p.x} ${p.y}"/>`;
    out += `<rect x="${p.x-60}" y="${p.y-14}" width="120" height="24" rx="6" fill="#fff" stroke="#8b5cf6"/>`;
    out += `<text class="s" x="${p.x}" y="${p.y+3}" text-anchor="middle" font-weight="700">${esc(p.label)}</text>`;
  });
  out += `<text class="cap" x="400" y="470" text-anchor="middle">Typical plant cell — cell wall, large vacuole, chloroplasts</text>`;
  return { svgCode: `${SVG_OPEN}${STYLE}${out}</svg>`, title: "Plant cell", description: "Labelled plant cell with cell wall and chloroplasts.", visualType: "labelled_diagram", labels };
}

function tplFoodChain() {
  const steps = ["Grass\n(Producer)","Grasshopper\n(Primary)","Frog\n(Secondary)","Snake\n(Tertiary)"];
  let out = `<text class="h" x="40" y="50">Example food chain</text>`;
  const w = 150, h = 90, gap = (760 - 4*w) / 3;
  steps.forEach((s, i) => {
    const x = 40 + i*(w+gap), y = 200;
    out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>`;
    const [a,b] = s.split("\n");
    out += `<text class="t" font-weight="700" x="${x+w/2}" y="${y+38}" text-anchor="middle">${esc(a)}</text>`;
    out += `<text class="s" x="${x+w/2}" y="${y+58}" text-anchor="middle">${esc(b)}</text>`;
    if (i < 3) out += `<path class="arrow" d="M ${x+w} ${y+h/2} L ${x+w+gap} ${y+h/2}"/>`;
  });
  out += `<text class="cap" x="400" y="360" text-anchor="middle">Arrows show the direction of energy flow.</text>`;
  return { svgCode: `${SVG_OPEN}${STYLE}${out}</svg>`, title: "Food chain", description: "Producer → primary → secondary → tertiary consumer.", visualType: "flowchart", labels: [] };
}

function tplSimpleCircuit() {
  let out = `<text class="h" x="40" y="50">Simple series circuit</text>`;
  // square wire
  out += `<rect x="180" y="160" width="440" height="220" fill="none" stroke="#1e1b4b" stroke-width="3"/>`;
  // battery
  out += `<line x1="380" y1="150" x2="380" y2="170" stroke="#1e1b4b" stroke-width="4"/>`;
  out += `<line x1="420" y1="140" x2="420" y2="180" stroke="#1e1b4b" stroke-width="6"/>`;
  out += `<text class="s" x="400" y="130" text-anchor="middle" font-weight="700">Cell (battery)</text>`;
  // bulb
  out += `<circle cx="400" cy="380" r="22" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>`;
  out += `<line x1="384" y1="364" x2="416" y2="396" stroke="#b45309" stroke-width="2"/>`;
  out += `<line x1="416" y1="364" x2="384" y2="396" stroke="#b45309" stroke-width="2"/>`;
  out += `<text class="s" x="400" y="430" text-anchor="middle" font-weight="700">Bulb</text>`;
  // switch
  out += `<circle cx="180" cy="270" r="5" fill="#1e1b4b"/>`;
  out += `<line x1="180" y1="270" x2="210" y2="250" stroke="#1e1b4b" stroke-width="3"/>`;
  out += `<text class="s" x="150" y="270" text-anchor="end" font-weight="700">Switch</text>`;
  // resistor (zig-zag)
  let zig = "M 600 250 ";
  for (let i = 0; i < 6; i++) zig += `L ${610 + i*8} ${i%2 ? 240 : 260} `;
  out += `<path d="${zig}" fill="none" stroke="#1e1b4b" stroke-width="3"/>`;
  out += `<text class="s" x="680" y="260" font-weight="700">Resistor</text>`;
  out += `<text class="cap" x="400" y="470" text-anchor="middle">All components are in series — same current flows through each.</text>`;
  return { svgCode: `${SVG_OPEN}${STYLE}${out}</svg>`, title: "Simple circuit", description: "A series circuit with a cell, switch, bulb and resistor.", visualType: "labelled_diagram", labels: [] };
}

function tplWaterCycle() {
  return { ...JSON.parse(JSON.stringify(renderCycleResult())), title: "Water cycle", description: "Evaporation → condensation → precipitation → collection.", visualType: "cycle", labels: [] };
}
function renderCycleResult() {
  return { svgCode: renderCycle("Water cycle", ["Evaporation","Condensation","Precipitation","Collection"]), labels: [] };
}

// ==================== Smart fallback when nothing else worked ====================
function smartFallback(args: { prompt: string; subject: string|null; topic: string|null; subtopic: string|null; kind: VisualKind; }) {
  const title = args.subtopic || args.topic || "Study visual";
  const description = `Auto-generated ${args.kind}`;
  const spec: any = { visual_type: args.kind, title, caption: description };
  // synthesize minimal but useful content
  switch (args.kind) {
    case "table":
    case "comparison":
      spec.rows = [
        ["Feature","Option A","Option B"],
        ["Definition","What A is","What B is"],
        ["Example","Example of A","Example of B"],
        ["Advantage","Pro of A","Pro of B"],
        ["Disadvantage","Con of A","Con of B"],
      ];
      break;
    case "flowchart":
    case "process":
      spec.nodes = [{id:"a",text:"Step 1"},{id:"b",text:"Step 2"},{id:"c",text:"Step 3"},{id:"d",text:"Result"}];
      spec.edges = [{from:"a",to:"b"},{from:"b",to:"c"},{from:"c",to:"d"}];
      break;
    case "cycle":
      spec.nodes = [{text:"Stage 1"},{text:"Stage 2"},{text:"Stage 3"},{text:"Stage 4"}];
      break;
    case "graph":
      spec.axes = { x_label: "x", y_label: "y", x_max: 10, y_max: 100 };
      spec.series = [{ name: "Trend", points: Array.from({length:11}, (_, i)=>[i, Math.round(i*i)]) }];
      break;
    case "bar_chart":
      spec.bars = [{label:"A",value:6},{label:"B",value:9},{label:"C",value:4},{label:"D",value:7}];
      break;
    case "formula":
      spec.formula = { expression: "y = mx + c", symbols: [
        {sym:"y",meaning:"output"},{sym:"m",meaning:"gradient"},{sym:"x",meaning:"input"},{sym:"c",meaning:"intercept"}
      ], example: "If m=2, c=3, x=4 → y = 2(4)+3 = 11" };
      break;
    default:
      spec.labels = [
        {label:"Part A",x:200,y:140,target_x:340,target_y:240},
        {label:"Part B",x:600,y:140,target_x:460,target_y:240},
        {label:"Part C",x:200,y:380,target_x:340,target_y:320},
        {label:"Part D",x:600,y:380,target_x:460,target_y:320},
      ];
  }
  return renderFromSpec(spec, args);
}
