import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFParse } from "pdf-parse";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const syllabiDir = path.join(root, "syllabi");
const subjectByFile = {
  Agriculture: "agriculture",
  Biology: "biology",
  Mathematics: "mathematics",
  Physical_Science: "physical-science",
};

function loadEnv() {
  try {
    const text = readFileSync(path.join(root, ".env"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  } catch {
    // Environment variables may already be supplied by the shell or CI.
  }
}

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function cleanLine(line) {
  return line
    .replace(/\u00ad/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isNoise(line) {
  return !line || /^-- \d+ of \d+ --$/.test(line) || /^©/.test(line) || /^\d+$/.test(line);
}

function parseLearningOutcomes(text, subjectKey) {
  const rawLines = text.split(/\r?\n/).map(cleanLine).filter((line) => !isNoise(line));
  const start = rawLines.reduce((last, line, index) => (/^(?:\d+\.\s+)?(?:curriculum content|syllabus content)/i.test(line) ? index : last), -1);
  const end = rawLines.findIndex((line, index) => index > start && /^(?:\d+\.\s+)?(?:practical assessment|appendix|glossary|assessment guide|scheme of assessment)/i.test(line));
  const lines = rawLines.slice(start >= 0 ? start + 1 : 0, end > start ? end : undefined);
  const points = [];
  let topicNumber = 0;
  let topicTitle = "General curriculum";
  let current = null;

  const flush = () => {
    if (!current || !current.text) return;
    points.push({
      subject_key: subjectKey,
      topic_id: `${subjectKey}-${topicNumber || 0}`,
      subtopic: topicTitle,
      code: `${subjectKey}.${topicNumber || 0}.${current.letter}`,
      content_point_text: current.text,
      sort_order: points.length,
      is_active: true,
    });
    current = null;
  };

  for (const line of lines) {
    const topic = line.match(/^(\d+(?:\.\d+)?)\.??\s+(.{4,})$/);
    if (topic && !/^learning outcomes?$/i.test(topic[2])) {
      flush();
      topicNumber = Number(topic[1]);
      topicTitle = topic[2].replace(/\s+continued$/i, "").trim();
      continue;
    }

    const outcome = line.match(/^\(([a-z]+)\)\s*(.*)$/i);
    if (outcome) {
      flush();
      current = { letter: outcome[1].toLowerCase(), text: outcome[2].trim() };
      continue;
    }

    if (current && !/^candidates should be able to:?$/i.test(line) && !/^learning outcomes?$/i.test(line)) {
      current.text = `${current.text} ${line}`.replace(/\s+/g, " ").trim();
    }
  }
  flush();
  const filtered = points.filter((point) => point.content_point_text.length >= 12);
  if (filtered.length >= 10) return filtered;

  // Agriculture and Mathematics use table-like outcome blocks without (a), (b) markers.
  // Keep each complete official block intact rather than inventing smaller objectives.
  const blocks = [];
  let block = null;
  for (const line of lines) {
    if (/^(?:candidates|learners) should be able(?: to)?\s*[:;.-]?$/i.test(line)) {
      if (block?.text) blocks.push(block);
      block = { title: topicTitle, text: "" };
      continue;
    }
    if (block && !/^learning outcomes?$/i.test(line) && !/^content$/i.test(line)) {
      block.text = `${block.text} ${line}`.replace(/\s+/g, " ").trim();
    }
  }
  if (block?.text) blocks.push(block);
  const blockPoints = blocks
    .filter((item) => item.text.length >= 30)
    .map((item, index) => ({
      subject_key: subjectKey,
      topic_id: `${subjectKey}-block-${index + 1}`,
      subtopic: item.title,
      code: `${subjectKey}.block.${index + 1}`,
      content_point_text: item.text,
      sort_order: index,
      is_active: true,
    }));
  if (blockPoints.length >= 2) return blockPoints;

  // Some PDFs flatten their two-column tables into plain text. Preserve those
  // curriculum sections in readable chunks instead of dropping the subject.
  const source = lines.filter((line) => !/^learning outcomes?$/i.test(line) && !/^content$/i.test(line));
  const chunks = [];
  for (let index = 0; index < source.length; index += 35) {
    const text = source.slice(index, index + 35).join(" ").replace(/\s+/g, " ").trim();
    if (text.length >= 200) chunks.push(text);
  }
  return chunks.map((text, index) => ({
    subject_key: subjectKey,
    topic_id: `${subjectKey}-section-${index + 1}`,
    subtopic: `Curriculum section ${index + 1}`,
    code: `${subjectKey}.section.${index + 1}`,
    content_point_text: text,
    sort_order: index,
    is_active: true,
  }));
}

async function extractFile(fileName) {
  const parser = new PDFParse({ data: await fs.readFile(path.join(syllabiDir, fileName)) });
  const result = await parser.getText();
  await parser.destroy();
  const prefix = fileName.split("_Syllabus")[0];
  const subjectKey = subjectByFile[prefix];
  if (!subjectKey) throw new Error(`Unknown syllabus filename: ${fileName}`);
  return parseLearningOutcomes(result.text, subjectKey);
}

async function main() {
  loadEnv();
  const files = (await fs.readdir(syllabiDir)).filter((file) => file.endsWith(".pdf"));
  const points = (await Promise.all(files.map(extractFile))).flat();
  if (!points.length) throw new Error("No learning outcomes were extracted from the syllabus PDFs.");

  if (process.argv.includes("--dry-run")) {
    for (const subject of Object.keys(subjectByFile).map((key) => subjectByFile[key])) {
      console.log(`${subject}: ${points.filter((point) => point.subject_key === subject).length} content points`);
    }
    console.log(`Dry run complete. ${points.length} content points are ready to import.`);
    return;
  }

  if (process.argv.includes("--sql")) {
    const migrationPath = path.join(root, "supabase", "migrations", "20260915150000_import_official_syllabi.sql");
    const values = points.map((point) => `(${[
      sql(point.subject_key), sql(point.topic_id), sql(point.subtopic), sql(point.code),
      sql(point.content_point_text), point.sort_order, point.is_active,
    ].join(", ")})`).join(",\n");
    const migration = `-- Import official LGCSE syllabus learning outcomes extracted from the PDFs in /syllabi.\nINSERT INTO public.syllabus_content_points (subject_key, topic_id, subtopic, code, content_point_text, sort_order, is_active)\nVALUES\n${values}\nON CONFLICT (subject_key, code) DO UPDATE SET\n  topic_id = EXCLUDED.topic_id,\n  subtopic = EXCLUDED.subtopic,\n  content_point_text = EXCLUDED.content_point_text,\n  sort_order = EXCLUDED.sort_order,\n  is_active = EXCLUDED.is_active,\n  updated_at = now();\n`;
    await fs.writeFile(migrationPath, migration, "utf8");
    console.log(`Wrote ${points.length} content points to ${path.relative(root, migrationPath)}`);
    return;
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before importing syllabi.");
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  for (let index = 0; index < points.length; index += 200) {
    const batch = points.slice(index, index + 200);
    const { error } = await supabase
      .from("syllabus_content_points")
      .upsert(batch, { onConflict: "subject_key,code" });
    if (error) throw error;
    console.log(`Imported ${Math.min(index + batch.length, points.length)}/${points.length} content points`);
  }
  console.log(`Done. Imported ${points.length} official syllabus learning outcomes.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
