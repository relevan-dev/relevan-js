import type { SearchHit } from "@relevan-dev/client";

import { type RelevanDocSearchHit, mapHitToDocSearch } from "@relevan-dev/react";

const DEFAULT_GROUP = "Docs";

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * The path of a page of the site, so that a result opens on the host the
 * reader is on: localhost, a preview deploy, or production. The index stores
 * the production URL. A URL of another host stays as it is.
 */
export function sitePath(url: string, hosts: ReadonlySet<string>): string {
  try {
    const parsed = new URL(url);
    if (!hosts.has(parsed.host)) {
      return url;
    }
    // A path that starts with "//" is a URL of another host to a browser, so
    // the leading slashes collapse to one.
    const path = parsed.pathname.replace(/^\/+/, "/");
    return `${path}${parsed.search}${parsed.hash}`;
  } catch {
    return url;
  }
}

function titleCase(segment: string): string {
  const words = segment.replace(/[-_]+/g, " ").trim();
  return words.length === 0 ? "" : `${words[0]?.toUpperCase() ?? ""}${words.slice(1)}`;
}

/**
 * Maps a hit of a sitemap source index to a DocSearch hit. The URL is the path
 * on the site, the group is the `section` of the page or else the first
 * segment of its path, and the snippet comes from the page body.
 */
export function mapDocusaurusHit(
  hit: SearchHit,
  hosts: ReadonlySet<string>,
): RelevanDocSearchHit | undefined {
  const url = text(hit.document["url"]);
  if (url === undefined) {
    return undefined;
  }
  const category =
    text(hit.document["section"]) ??
    text(titleCase(text(hit.document["path_prefix"]) ?? "")) ??
    DEFAULT_GROUP;
  const document = { ...hit.document, url: sitePath(url, hosts), category };
  return mapHitToDocSearch({ ...hit, document }, { fields: { content: "body" } });
}

/** The hosts whose URLs are pages of this site: the host of `siteConfig.url` and the host of the page. */
export function siteHosts(siteUrl: string, pageHost: string | undefined): Set<string> {
  const hosts = new Set<string>();
  try {
    hosts.add(new URL(siteUrl).host);
  } catch {
    // A site URL that does not parse names no host.
  }
  if (pageHost !== undefined && pageHost.length > 0) {
    hosts.add(pageHost);
  }
  return hosts;
}
