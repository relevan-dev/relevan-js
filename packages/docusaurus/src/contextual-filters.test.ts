import { describe, expect, it } from "vitest";

import {
  type DocsVersion,
  contextualFilters,
  primaryLanguage,
  versionValue,
} from "./contextual-filters.js";

// Example data: a docs plugin with an unreleased version and two released ones.
const VERSIONS: DocsVersion[] = [
  { name: "current", label: "Next", isLast: false },
  { name: "3.x", label: "3.x", isLast: true },
  { name: "v2", label: "Version 2 (old)", isLast: false },
];

const ONE_LOCALE = { locale: "en", locales: ["en"] };

describe(versionValue, () => {
  it("gives the value that a sitemap source stores", () => {
    expect(versionValue("v2")).toBe("2");
    expect(versionValue("Version 2 (old)")).toBe("2");
    expect(versionValue(" 3.X - latest")).toBe("3.x");
    expect(versionValue("Next")).toBe("next");
    expect(versionValue("current")).toBe("current");
  });
});

describe(primaryLanguage, () => {
  it("keeps the language of a locale", () => {
    expect(primaryLanguage("pt-BR")).toBe("pt");
    expect(primaryLanguage("zh_Hans")).toBe("zh");
    expect(primaryLanguage("FR")).toBe("fr");
  });
});

describe(contextualFilters, () => {
  it("leaves out the other versions of the docs plugin of the page", () => {
    const filters = contextualFilters({
      ...ONE_LOCALE,
      docs: { default: { versions: VERSIONS } },
      active: { pluginId: "default", versionName: "v2" },
    });
    expect(filters).toEqual([{ field: "version", notValues: ["3.x", "current", "next"] }]);
  });

  it("keeps the latest version on a page that is not a docs page", () => {
    const filters = contextualFilters({
      ...ONE_LOCALE,
      docs: { default: { versions: VERSIONS } },
      active: undefined,
    });
    expect(filters).toEqual([{ field: "version", notValues: ["2", "current", "next"] }]);
  });

  it("keeps the latest version of a plugin that the page is not in", () => {
    const filters = contextualFilters({
      ...ONE_LOCALE,
      docs: {
        default: { versions: VERSIONS },
        api: {
          versions: [
            { name: "current", label: "1.1", isLast: true },
            { name: "1.0", label: "1.0", isLast: false },
          ],
        },
      },
      active: { pluginId: "default", versionName: "current" },
    });
    // "current" is the shown version of both plugins, so it is never left out.
    expect(filters).toEqual([{ field: "version", notValues: ["1.0", "2", "3.x"] }]);
  });

  it("sends no version filter when no docs plugin has two versions", () => {
    const filters = contextualFilters({
      ...ONE_LOCALE,
      docs: { default: { versions: [{ name: "current", label: "Next", isLast: true }] } },
      active: { pluginId: "default", versionName: "current" },
    });
    expect(filters).toEqual([]);
  });

  it("leaves out the languages of the other locales", () => {
    const filters = contextualFilters({
      locale: "pt-BR",
      locales: ["en", "pt-BR", "pt-PT", "fr"],
      docs: {},
      active: undefined,
    });
    expect(filters).toEqual([{ field: "lang", notValues: ["en", "fr"] }]);
  });

  it("sends no language filter on a site with one language", () => {
    const filters = contextualFilters({
      locale: "en",
      locales: ["en", "en-GB"],
      docs: {},
      active: undefined,
    });
    expect(filters).toEqual([]);
  });
});
