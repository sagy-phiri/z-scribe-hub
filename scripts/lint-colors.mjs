import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const sourceRoot = join(process.cwd(), "src");
const colorAllowlist = new Set([
  // These are fixed visualization colors or provider logos rather than UI palette choices.
  "components/ui/chart.tsx",
  "components/StudyTimetable.tsx",
  "pages/Auth.tsx",
  "components/landing/workbookArt.tsx",
  "components/landing/workbooks.css",
]);
const paletteClass =
  /(?:bg|text|border|ring|shadow|from|via|to|fill|stroke|divide|outline|decoration|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-(?:950|900|800|700|600|500|400|300|200|100|50))?(?:\/\d{1,3})?(?=$|[\s"'`])/g;
const hexColor = /#[\da-f]{3,8}\b/gi;
const rawRgbColor = /rgba?\(\s*[\d.]+/gi;
const violations = [];

async function checkDirectory(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await checkDirectory(path);
      continue;
    }
    if (!entry.isFile() || !path.endsWith(".tsx")) continue;

    const relativePath = relative(sourceRoot, path).replaceAll("\\", "/");
    const source = await readFile(path, "utf8");
    const allowFixedColors = colorAllowlist.has(relativePath);
    const palettes = allowFixedColors ? [] : [...source.matchAll(paletteClass)];
    const hexColors = allowFixedColors ? [] : [...source.matchAll(hexColor)];
    const rgbColors = allowFixedColors ? [] : [...source.matchAll(rawRgbColor)];
    for (const match of [...palettes, ...hexColors, ...rgbColors]) {
      const line = source.slice(0, match.index).split("\n").length;
      violations.push(`${relativePath}:${line}: replace ${match[0]} with a theme token`);
    }
  }
}

await checkDirectory(sourceRoot);
if (violations.length) {
  console.error(`Found non-theme colors in TSX:\n${violations.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("No raw palette classes or non-allow-listed hex/RGB colors in TSX.");
}
