/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

import packageJson from "../package.json" with { type: "json" };

// The source of every module of the package, by its path from `src`.
const sources: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(["./*.ts", "./*.tsx", "!./*.test.ts", "!./*.test.tsx"], {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).map(([path, source]) => [path.replace(/^\.\//, ""), source]),
);

/** The specifiers of the static and dynamic imports and re-exports of a module. */
function importsOf(source: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
  return [...source.matchAll(pattern)].flatMap((match) => (match[1] ? [match[1]] : []));
}

/** Every bare module that `entry` loads, through the modules of this package. */
function externalImports(entry: string): Set<string> {
  const external = new Set<string>();
  const seen = new Set<string>();
  const pending = [entry];
  while (pending.length > 0) {
    const file = pending.pop() ?? "";
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const source = sources[file];
    if (source === undefined) {
      throw new Error(`no source for ${file}`);
    }
    for (const specifier of importsOf(source)) {
      if (specifier.startsWith("./")) {
        const base = specifier.slice(2).replace(/\.js$/, "");
        pending.push(sources[`${base}.ts`] === undefined ? `${base}.tsx` : `${base}.ts`);
      } else {
        external.add(specifier);
      }
    }
  }
  return external;
}

describe("the collector entry", () => {
  it("is the subpath export @relevan-dev/client/collector", () => {
    expect(packageJson.exports["./collector"]).toEqual({
      types: "./dist/collector.d.ts",
      default: "./dist/collector.js",
    });
  });

  it("loads no module outside the package", () => {
    expect(externalImports("collector.ts")).toEqual(new Set());
  });
});

describe("the main entry", () => {
  it("loads no module outside the package, so it runs in any browser or framework", () => {
    expect(externalImports("index.ts")).toEqual(new Set());
  });
});
