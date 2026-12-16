// Writes the version of each package.json into the `VERSION` constant of its
// src/version.ts. `changeset version` bumps package.json only, so the release
// pull request runs this after it, and the integration label of each package
// names the version that npm publishes.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const VERSION_PATTERN = /export const VERSION = "[^"]*";/;

const packagesDir = join(import.meta.dirname, "..", "packages");

for (const name of readdirSync(packagesDir)) {
  const versionFile = join(packagesDir, name, "src", "version.ts");
  if (!existsSync(versionFile)) {
    continue;
  }
  const manifest: unknown = JSON.parse(
    readFileSync(join(packagesDir, name, "package.json"), "utf8"),
  );
  if (typeof manifest !== "object" || manifest === null || !("version" in manifest)) {
    throw new Error(`packages/${name}/package.json has no version`);
  }
  const version = String(manifest.version);
  const source = readFileSync(versionFile, "utf8");
  if (!VERSION_PATTERN.test(source)) {
    throw new Error(`packages/${name}/src/version.ts has no VERSION constant`);
  }
  const next = source.replace(
    VERSION_PATTERN,
    `export const VERSION = ${JSON.stringify(version)};`,
  );
  if (next !== source) {
    writeFileSync(versionFile, next);
    console.log(`packages/${name}: VERSION = ${version}`);
  }
}
