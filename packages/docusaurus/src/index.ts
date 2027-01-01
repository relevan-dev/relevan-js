import type {
  LoadContext,
  Plugin,
  ThemeConfig,
  ThemeConfigValidationContext,
} from "@docusaurus/types";

import { readDefaultCodeTranslationMessages } from "@docusaurus/theme-translations";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type RelevanThemeConfig, parseThemeConfig } from "./theme-config.js";

export { type RelevanThemeConfig, parseThemeConfig } from "./theme-config.js";
export { VERSION } from "./version.js";

/** The path of the well-known file that proves control of the domain, under the build output. */
export const VERIFICATION_FILE = join(".well-known", "relevan-verify.txt");

/**
 * Checks `themeConfig.relevan` when Docusaurus loads the config, so a missing
 * field fails the build with a message that names it.
 */
export function validateThemeConfig({
  themeConfig,
}: ThemeConfigValidationContext<ThemeConfig>): ThemeConfig {
  return { ...themeConfig, relevan: parseThemeConfig(themeConfig["relevan"]) };
}

/**
 * The Docusaurus theme of Relevan search. It gives the `SearchBar` theme
 * component, and the build writes the well-known verification file when
 * `themeConfig.relevan.verification` is set.
 */
export default function relevanDocusaurusTheme(context: LoadContext): Plugin {
  const config: RelevanThemeConfig = parseThemeConfig(context.siteConfig.themeConfig["relevan"]);
  return {
    name: "@relevan-dev/docusaurus",
    getThemePath: () => fileURLToPath(new URL("theme", import.meta.url)),
    // The texts of the button and the modal use the ids of the Algolia theme,
    // so they take its translations for each locale.
    getDefaultCodeTranslationMessages: async () =>
      readDefaultCodeTranslationMessages({
        locale: context.i18n.currentLocale,
        name: "theme-search-algolia",
      }),
    async postBuild({ outDir }) {
      if (config.verification === undefined) {
        return;
      }
      const file = join(outDir, VERIFICATION_FILE);
      await mkdir(join(file, ".."), { recursive: true });
      await writeFile(file, `${config.verification}\n`);
    },
  };
}

relevanDocusaurusTheme.validateThemeConfig = validateThemeConfig;
