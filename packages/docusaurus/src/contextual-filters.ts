import type { SearchFilter } from "@relevan-dev/client";

/** One version of a docs plugin, as `useAllDocsData` gives it. */
export interface DocsVersion {
  name: string;
  label: string;
  isLast: boolean;
}

/** The context of the page that the filters follow. */
export interface SearchContext {
  /** The locale of the page. */
  locale: string;
  /** Every locale of the site. */
  locales: readonly string[];
  /** The versions of each docs plugin, by plugin id. */
  docs: Readonly<Record<string, { versions: readonly DocsVersion[] }>>;
  /** The docs plugin and version of the page, when the page is a docs page. */
  active: { pluginId: string; versionName: string } | undefined;
}

/** A trailing role note, as in `9.x (latest)` or `v8 - stable`. */
const ROLE_NOTE = /\s*(?:\(\s*\w+\s*\)|[-–]\s*(?:latest|current|stable|next))$/;
const VERSION_PREFIX = /^v(?:ersion)?\s*(?=\d)/;

/**
 * A version name or label as a sitemap source stores it in the `version`
 * field: lower case, without a `v` prefix or a role note.
 */
export function versionValue(text: string): string {
  return text.trim().toLowerCase().replace(ROLE_NOTE, "").replace(VERSION_PREFIX, "");
}

function versionValues(version: DocsVersion): string[] {
  return [version.name, version.label].map(versionValue).filter((value) => value.length > 0);
}

/** The language of a locale as a sitemap source stores it in the `lang` field, such as `pt` for `pt-BR`. */
export function primaryLanguage(locale: string): string {
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? "";
}

function languageFilter(context: SearchContext): SearchFilter | undefined {
  const current = primaryLanguage(context.locale);
  const others = new Set(context.locales.map(primaryLanguage));
  others.delete(current);
  others.delete("");
  return others.size === 0
    ? undefined
    : { field: "lang", notValues: Array.from(others).toSorted() };
}

function versionFilter(context: SearchContext): SearchFilter | undefined {
  const keep = new Set<string>();
  const leaveOut = new Set<string>();
  for (const [pluginId, { versions }] of Object.entries(context.docs)) {
    if (versions.length < 2) {
      continue;
    }
    const shown =
      context.active?.pluginId === pluginId
        ? versions.find((version) => version.name === context.active?.versionName)
        : versions.find((version) => version.isLast);
    for (const version of versions) {
      const target = version === shown ? keep : leaveOut;
      for (const value of versionValues(version)) {
        target.add(value);
      }
    }
  }
  for (const value of keep) {
    leaveOut.delete(value);
  }
  return leaveOut.size === 0
    ? undefined
    : { field: "version", notValues: Array.from(leaveOut).toSorted() };
}

/**
 * The filters that keep a search to the version and the language of the page.
 * On a docs page, the other versions of its docs plugin are left out. On any
 * other page, each versioned docs plugin shows its latest version. The other
 * locales of the site are left out. Each filter is a `notValues` filter, so a
 * page with no `version` or `lang` value, such as a blog post, still matches.
 */
export function contextualFilters(context: SearchContext): SearchFilter[] {
  return [versionFilter(context), languageFilter(context)].filter(
    (filter): filter is SearchFilter => filter !== undefined,
  );
}
