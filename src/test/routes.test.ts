import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd(), "src");

describe("internal route links", () => {
  it("every registered and linked route points to an App route", () => {
    const app = fs.readFileSync(path.join(root, "App.tsx"), "utf8");
    const registered = new Set([...app.matchAll(/path="([^"]+)"/g)].map((match) => match[1]));

    const linked = new Set<string>();
    for (const file of walk(root)) {
      if (!/\.(ts|tsx)$/.test(file) || file.endsWith("routes.test.ts")) continue;
      const text = fs.readFileSync(file, "utf8");
      for (const match of text.matchAll(/(?:to=|navigate\()[`"'](\/[^`"'?]*)/g)) {
        linked.add(match[1]);
      }
      for (const match of text.matchAll(/path:\s*[`"'](\/[^`"'?]*)/g)) {
        linked.add(match[1]);
      }
    }

    const missing = [...linked].filter((route) => {
      if (!route || route === "/" || route.startsWith("/#")) return false;
      return ![...registered].some((registeredRoute) => {
        if (registeredRoute.includes(":")) {
          const prefix = registeredRoute.split(":")[0];
          return route.startsWith(prefix);
        }
        return registeredRoute === route;
      });
    });
    expect(missing).toEqual([]);
  });
});

function walk(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(full);
    return [full];
  });
}
