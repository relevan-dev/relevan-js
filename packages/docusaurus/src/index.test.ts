import type { LoadContext, Plugin } from "@docusaurus/types";

import { existsSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import relevanDocusaurusTheme, { VERIFICATION_FILE, validateThemeConfig } from "./index.js";

const RELEVAN = { orgSlug: "acme", indexName: "docs", publishableKey: "relevan_pub_test" };

function contextWith(relevan: Record<string, unknown>): LoadContext {
  // Only siteConfig.themeConfig is read.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a test double of the parts the plugin reads
  return { siteConfig: { themeConfig: { relevan } } } as unknown as LoadContext;
}

async function build(plugin: Plugin): Promise<string> {
  const outDir = await mkdtemp(join(tmpdir(), "relevan-docusaurus-"));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- postBuild reads only outDir
  await plugin.postBuild?.({ outDir } as Parameters<NonNullable<Plugin["postBuild"]>>[0]);
  return outDir;
}

describe("the theme plugin", () => {
  it("writes the well-known verification file", async () => {
    const outDir = await build(
      relevanDocusaurusTheme(contextWith({ ...RELEVAN, verification: "relevan-verify=abc123" })),
    );
    await expect(readFile(join(outDir, VERIFICATION_FILE), "utf8")).resolves.toBe(
      "relevan-verify=abc123\n",
    );
  });

  it("writes no file without a verification body", async () => {
    const outDir = await build(relevanDocusaurusTheme(contextWith(RELEVAN)));
    expect(existsSync(join(outDir, VERIFICATION_FILE))).toBe(false);
  });

  it("gives Docusaurus the theme folder with the SearchBar component", () => {
    const themePath = relevanDocusaurusTheme(contextWith(RELEVAN)).getThemePath?.();
    expect(themePath).toMatch(/theme$/);
    expect(existsSync(join(themePath ?? "", "SearchBar", "index.tsx"))).toBe(true);
  });

  it("checks the theme config when Docusaurus loads it", () => {
    expect(Reflect.get(relevanDocusaurusTheme, "validateThemeConfig")).toBe(validateThemeConfig);
    expect(() =>
      validateThemeConfig({ themeConfig: { relevan: {} }, validate: (_schema, value) => value }),
    ).toThrow("themeConfig.relevan.orgSlug");
  });
});
