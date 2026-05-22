/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type VisualKind =
  | "diagram"
  | "labelled_diagram"
  | "table"
  | "comparison"
  | "flowchart"
  | "process"
  | "cycle"
  | "graph"
  | "formula"
  | "auto";

const ALLOWED: VisualKind[] = [
  "diagram", "labelled_diagram", "table", "comparison",
  "flowchart", "process", "cycle", "graph", "formula", "auto",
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

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await authClient.auth.getUser();
    if (userErr || !user) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabase = createClient(supabaseUrl, serviceKey);
    const userEmail = user.email?.toLowerCase() || "";

    // Admin gate
    const { data: roles } = await supabase
      .from("user_roles").select("role").eq("user_id", user.id);
    const roleSet = new Set((roles || []).map((r: any) => r.role));
    const isAdmin = userEmail === "saggyphiri@outlook.com" ||
      roleSet.has("admin") || roleSet.has("super_admin") ||
      roleSet.has("content_editor") || roleSet.has("visuals_editor");
    if (!isAdmin) return jsonResponse({ error: "Forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const visualType = asKind(body.visualType || body.visual_type || "auto");
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) return jsonResponse({ error: "Missing prompt" }, 400);
    if (prompt.length > 3000) return jsonResponse({ error: "Prompt too long" }, 400);

    const normalized = `${subject || ""}|${topic || ""}|${subtopic || ""}|${visualType}|${prompt}`.toLowerCase();
    const hash = await sha256(normalized);

    if (!forceRegenerate) {
      const { data: cached } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash).maybeSingle();
      if (cached?.image_url && cached?.svg_code) {
        return jsonResponse({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code,
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || (subtopic || topic || "Diagram"),
          description: cached.description || "",
          visualType: cached.visual_type || visualType,
          labels: cached.labels || [],
        });
      }
    }

    const result = await generateWithRouter({
      prompt, subject, topic, subtopic, visualType, hash, supabase, userId: user.id,
    });

    await supabase.from("diagram_images").upsert({
      prompt_hash: hash, prompt,
      image_url: result.imageUrl, svg_code: result.svgCode, provider: result.provider,
      title: result.title, description: result.description,
      visual_type: result.visualType, labels: result.labels,
      subject, topic, subtopic, created_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "prompt_hash" });

    if (saveToVisuals && subject && topic && subtopic) {
      await supabase.from("zscribe_visuals").insert({
        subject, topic, subtopic,
        visual_type: result.visualType,
        title: result.title,
        description: result.description,
        svg_code: result.svgCode,
        image_url: result.imageUrl,
        labels: result.labels,
        status: "needs_review",
        created_by: user.id,
        updated_at: new Date().toISOString(),
      });
    }

    return jsonResponse({
      imageUrl: result.imageUrl,
      svgCode: result.svgCode,
      cached: false,
      provider: result.provider,
      title: result.title,
      description: result.description,
      visualType: result.visualType,
      labels: result.labels,
    });
  } catch (e) {
    console.error("generate-diagram error:", e);
    return jsonResponse({ error: e instanceof Error ? e.message : "Unknown" }, 500);
  }
});

// ---------------- AI generation ----------------

async function generateWithRouter(args: {
  prompt: string; subject: string | null; topic: string | null; subtopic: string | null;
  visualType: VisualKind; hash: string; supabase: any; userId: string;
}) {
  let provider = "fallback";
  try {
    const out = await callWithFallback(
      [
        { role: "system", content: "You are Z-Scribe Visual Engine. Return ONLY valid JSON. No markdown fences." },
        { role: "user", content: buildPrompt(args) },
      ],
      { functionName: "generate-diagram", userId: args.userId },
    );
    provider = out.provider || "ai-router";
    const parsed = safeJson(out.text);

    const rawSvg = clean(parsed.svg_code);
    if (!rawSvg || !rawSvg.includes("<svg")) throw new Error("No svg in AI response");
    const svg = sanitizeSvg(rawSvg);
    if (isPlaceholder(svg)) throw new Error("Placeholder svg from AI");

    const imageUrl = await uploadSvg(args.supabase, svg, args.hash);
    return {
      imageUrl, svgCode: svg, provider,
      title: clean(parsed.title) || (args.subtopic || args.topic || "Diagram"),
      description: clean(parsed.description) || "Educational visual.",
      visualType: clean(parsed.visual_type) || args.visualType,
      labels: Array.isArray(parsed.labels) ? parsed.labels : [],
    };
  } catch (e) {
    if (isCreditsExhaustedError(e)) console.warn("AI credits exhausted; using smart fallback.");
    else console.warn("AI SVG failed, fallback:", e instanceof Error ? e.message : e);
    const fb = buildSmartFallback(args);
    const imageUrl = await uploadSvg(args.supabase, fb.svgCode, `${args.hash}-fb`);
    return { imageUrl, ...fb, provider: `${provider}-smart-fallback` };
  }
}

function buildPrompt(args: {
  prompt: string; subject: string | null; topic: string | null; subtopic: string | null; visualType: VisualKind;
}) {
  return `Create a premium educational SVG visual for an LGCSE student.

Subject: ${args.subject || "n/a"}
Topic: ${args.topic || "n/a"}
Subtopic: ${args.subtopic || "n/a"}
Requested visual type: ${args.visualType}

Request: ${args.prompt}

Return JSON ONLY in this exact shape:
{
  "title": "short title",
  "description": "one sentence",
  "visual_type": "diagram|labelled_diagram|table|comparison|flowchart|process|cycle|graph|formula",
  "labels": [{"label":"string","x":100,"y":100}],
  "svg_code": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'> ... </svg>"
}

Hard rules:
- Begin svg with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"> and end with </svg>.
- SVG must be self-contained, complete, accurate, and useful for exam revision.
- NO scripts, NO foreignObject, NO event handlers (onload, onclick, etc.), NO external images, NO javascript: links.
- Light/white background. Readable text (>= 14px). High contrast. Mobile-friendly.
- Accent colours from purple/cyan/blue/green/amber. Rounded shapes. Soft optional filters only.

Visual-type playbook (follow the requested type):
- table / comparison: a real SVG table with header row, columns, divider lines, readable cells.
- flowchart / process / cycle: numbered nodes connected by arrows; cycle = closed loop.
- graph: x and y axes with arrows, axis titles, units if known, gridlines, plotted curve/bars, brief caption.
- labelled_diagram / diagram / auto: clear central object with leader lines and bold labels.
- formula: large formula card, symbol legend ("where: F = force, ..."), units, and a small worked example.

Do NOT return placeholders like "<svg viewBox='0 0 800 500'>...</svg>". Do NOT leave svg_code empty.`;
}

function safeJson(text: string): any {
  if (!text) return {};
  const stripped = text.replace(/```json\s*|\s*```/g, "").trim();
  // try direct
  try { return JSON.parse(stripped); } catch {}
  // try to grab first {...}
  const m = stripped.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return {};
}

function sanitizeSvg(svg: string): string {
  let s = svg.trim();
  // ensure xmlns
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/viewBox=/.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 800 500"');
  // remove dangerous bits
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "");
  s = s.replace(/javascript\s*:/gi, "");
  return s;
}

function isPlaceholder(svg: string): boolean {
  const inner = svg.replace(/<svg[^>]*>/i, "").replace(/<\/svg>\s*$/i, "").trim();
  if (inner.length < 60) return true;
  if (/^\.{3,}$/.test(inner)) return true;
  if (inner === "..." || /^<!--[\s\S]*-->$/.test(inner)) return true;
  return false;
}

async function uploadSvg(supabase: any, svg: string, hash: string): Promise<string> {
  const path = `generated/${hash}.svg`;
  const bytes = new TextEncoder().encode(svg);
  const { error } = await supabase.storage
    .from("diagram-images")
    .upload(path, bytes, { contentType: "image/svg+xml", upsert: true });
  if (error) throw new Error(`SVG upload failed: ${error.message}`);
  const { data } = supabase.storage.from("diagram-images").getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("No public URL");
  return data.publicUrl;
}

// ---------------- Smart fallback SVGs ----------------

function buildSmartFallback(args: {
  prompt: string; subject: string | null; topic: string | null; subtopic: string | null; visualType: VisualKind;
}) {
  const title = args.subtopic || args.topic || args.subject || "Study Visual";
  const description = `Auto-generated ${args.visualType} for ${title}`;
  let svgCode = "";
  let labels: any[] = [];

  switch (args.visualType) {
    case "table":
    case "comparison":
      svgCode = fallbackTable(title, args.prompt);
      break;
    case "flowchart":
    case "process":
      svgCode = fallbackFlowchart(title, args.prompt);
      break;
    case "cycle":
      svgCode = fallbackCycle(title);
      break;
    case "graph":
      svgCode = fallbackGraph(title);
      break;
    case "formula":
      svgCode = fallbackFormula(title, args.prompt);
      break;
    default:
      svgCode = fallbackLabelled(title, args.prompt);
      labels = [
        { label: "Part A", x: 200, y: 160 },
        { label: "Part B", x: 600, y: 160 },
        { label: "Core idea", x: 400, y: 380 },
      ];
  }
  return { svgCode, title, description, visualType: args.visualType, labels };
}

const SVG_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">`;
const STYLE = `<defs><style>
  .bg{fill:#ffffff} .card{fill:#f5f3ff;stroke:#8b5cf6;stroke-width:2;rx:14}
  .h{fill:#1e1b4b;font:700 22px sans-serif} .t{fill:#1f2937;font:16px sans-serif}
  .s{fill:#475569;font:14px sans-serif} .accent{fill:#06b6d4} .arrow{stroke:#8b5cf6;stroke-width:2;fill:none;marker-end:url(#a)}
</style><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8b5cf6"/></marker></defs><rect class="bg" width="800" height="500"/>`;

function escapeXml(s: string) {
  return String(s).replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c] as string));
}

function fallbackTable(title: string, prompt: string) {
  const items = (prompt || "").split(/[\n,;]/).map(s => s.trim()).filter(Boolean).slice(0, 4);
  const a = items[0] || "Option A";
  const b = items[1] || "Option B";
  const rows = [
    ["Definition", `What ${a} is`, `What ${b} is`],
    ["Process", "How it works", "How it works"],
    ["Advantages", "Key pros", "Key pros"],
    ["Disadvantages", "Key cons", "Key cons"],
    ["Use case", "When to use", "When to use"],
  ];
  const colW = [200, 260, 260];
  const x0 = 40, y0 = 90, rowH = 56;
  let body = `<text class="h" x="40" y="50">${escapeXml(title)}</text>`;
  body += `<rect x="${x0}" y="${y0}" width="${colW[0]+colW[1]+colW[2]}" height="${rowH*(rows.length+1)}" fill="#ffffff" stroke="#8b5cf6" stroke-width="2" rx="12"/>`;
  // header
  body += `<rect x="${x0}" y="${y0}" width="${colW[0]+colW[1]+colW[2]}" height="${rowH}" fill="#ede9fe"/>`;
  body += `<text class="t" font-weight="700" x="${x0+16}" y="${y0+34}">Feature</text>`;
  body += `<text class="t" font-weight="700" x="${x0+colW[0]+16}" y="${y0+34}">${escapeXml(a)}</text>`;
  body += `<text class="t" font-weight="700" x="${x0+colW[0]+colW[1]+16}" y="${y0+34}">${escapeXml(b)}</text>`;
  rows.forEach((r, i) => {
    const y = y0 + rowH * (i + 1);
    body += `<line x1="${x0}" y1="${y}" x2="${x0+colW[0]+colW[1]+colW[2]}" y2="${y}" stroke="#c4b5fd"/>`;
    body += `<text class="s" x="${x0+16}" y="${y+34}">${escapeXml(r[0])}</text>`;
    body += `<text class="s" x="${x0+colW[0]+16}" y="${y+34}">${escapeXml(r[1])}</text>`;
    body += `<text class="s" x="${x0+colW[0]+colW[1]+16}" y="${y+34}">${escapeXml(r[2])}</text>`;
  });
  // col dividers
  body += `<line x1="${x0+colW[0]}" y1="${y0}" x2="${x0+colW[0]}" y2="${y0+rowH*(rows.length+1)}" stroke="#c4b5fd"/>`;
  body += `<line x1="${x0+colW[0]+colW[1]}" y1="${y0}" x2="${x0+colW[0]+colW[1]}" y2="${y0+rowH*(rows.length+1)}" stroke="#c4b5fd"/>`;
  return `${SVG_OPEN}${STYLE}${body}</svg>`;
}

function fallbackFlowchart(title: string, prompt: string) {
  const steps = (prompt || "").split(/[\n.;]/).map(s => s.trim()).filter(Boolean).slice(0, 4);
  while (steps.length < 4) steps.push(`Step ${steps.length + 1}`);
  let body = `<text class="h" x="40" y="50">${escapeXml(title)}</text>`;
  steps.forEach((s, i) => {
    const x = 60 + i * 180;
    body += `<rect x="${x}" y="180" width="160" height="120" rx="16" fill="#f5f3ff" stroke="#8b5cf6" stroke-width="2"/>`;
    body += `<circle cx="${x+22}" cy="202" r="14" fill="#06b6d4"/><text x="${x+22}" y="207" text-anchor="middle" fill="#fff" font="700 14px sans-serif">${i+1}</text>`;
    body += `<foreignObjectStub/>`;
    const words = escapeXml(s).slice(0, 60);
    body += `<text class="t" x="${x+80}" y="250" text-anchor="middle">${words.slice(0,18)}</text>`;
    if (words.length > 18) body += `<text class="s" x="${x+80}" y="272" text-anchor="middle">${words.slice(18,38)}</text>`;
    if (i < steps.length - 1) body += `<path class="arrow" d="M ${x+160} 240 L ${x+180} 240"/>`;
  });
  return `${SVG_OPEN}${STYLE}${body.replace(/<foreignObjectStub\/>/g,"")}</svg>`;
}

function fallbackCycle(title: string) {
  const cx = 400, cy = 280, r = 150;
  const steps = ["Stage 1", "Stage 2", "Stage 3", "Stage 4"];
  let body = `<text class="h" x="40" y="50">${escapeXml(title)} — Cycle</text>`;
  body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="6 6"/>`;
  steps.forEach((s, i) => {
    const a = (i / steps.length) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    body += `<circle cx="${x}" cy="${y}" r="36" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/>`;
    body += `<text x="${x}" y="${y-4}" text-anchor="middle" fill="#1e1b4b" font="700 14px sans-serif">${i+1}</text>`;
    body += `<text x="${x}" y="${y+14}" text-anchor="middle" class="s">${escapeXml(s)}</text>`;
  });
  return `${SVG_OPEN}${STYLE}${body}</svg>`;
}

function fallbackGraph(title: string) {
  let body = `<text class="h" x="40" y="50">${escapeXml(title)}</text>`;
  // axes
  body += `<line x1="100" y1="100" x2="100" y2="420" stroke="#1e1b4b" stroke-width="2" marker-end="url(#a)"/>`;
  body += `<line x1="100" y1="420" x2="720" y2="420" stroke="#1e1b4b" stroke-width="2" marker-end="url(#a)"/>`;
  body += `<text class="s" x="60" y="110">y</text><text class="s" x="730" y="440">x</text>`;
  // gridlines
  for (let i = 1; i <= 5; i++) {
    const y = 420 - i * 60;
    body += `<line x1="100" y1="${y}" x2="720" y2="${y}" stroke="#e2e8f0"/>`;
    body += `<text class="s" x="70" y="${y+5}" text-anchor="end">${i*10}</text>`;
  }
  // curve
  let d = "M 100 420";
  for (let i = 0; i <= 30; i++) {
    const x = 100 + i * 20.6;
    const y = 420 - 280 * (1 - Math.exp(-i / 8));
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  body += `<path d="${d}" fill="none" stroke="#06b6d4" stroke-width="3"/>`;
  body += `<text class="s" x="400" y="470" text-anchor="middle">Trend visualised — replace with real data when AI is available.</text>`;
  return `${SVG_OPEN}${STYLE}${body}</svg>`;
}

function fallbackFormula(title: string, prompt: string) {
  const formula = (prompt || "").split(/\n/)[0]?.slice(0, 50) || "y = mx + c";
  let body = `<text class="h" x="40" y="50">${escapeXml(title)} — Formula card</text>`;
  body += `<rect x="80" y="100" width="640" height="140" rx="18" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/>`;
  body += `<text x="400" y="190" text-anchor="middle" fill="#1e1b4b" font="700 38px serif">${escapeXml(formula)}</text>`;
  body += `<text class="s" x="100" y="290" font-weight="700">Where:</text>`;
  ["• y — output value", "• m — gradient (rate of change)", "• x — input value", "• c — y-intercept (start value)"]
    .forEach((line, i) => { body += `<text class="s" x="120" y="${320 + i*26}">${line}</text>`; });
  body += `<text class="s" x="500" y="320" font-weight="700">Tiny example:</text>`;
  body += `<text class="s" x="500" y="346">If m=2, c=3, x=4 → y = 2(4)+3 = 11</text>`;
  return `${SVG_OPEN}${STYLE}${body}</svg>`;
}

function fallbackLabelled(title: string, prompt: string) {
  let body = `<text class="h" x="40" y="50">${escapeXml(title)}</text>`;
  body += `<ellipse cx="400" cy="270" rx="180" ry="120" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2"/>`;
  body += `<text x="400" y="276" text-anchor="middle" class="t" font-weight="700">${escapeXml(prompt.slice(0, 30) || "Core concept")}</text>`;
  const pts = [
    { x: 180, y: 150, l: "Label A" },
    { x: 620, y: 150, l: "Label B" },
    { x: 180, y: 390, l: "Label C" },
    { x: 620, y: 390, l: "Label D" },
  ];
  pts.forEach(p => {
    body += `<line x1="400" y1="270" x2="${p.x}" y2="${p.y}" stroke="#8b5cf6" stroke-dasharray="4 4"/>`;
    body += `<circle cx="${p.x}" cy="${p.y}" r="6" fill="#06b6d4"/>`;
    body += `<text x="${p.x}" y="${p.y - 12}" text-anchor="middle" class="s" font-weight="700">${p.l}</text>`;
  });
  return `${SVG_OPEN}${STYLE}${body}</svg>`;
}
