/**
 * The version path of the feedback route. Every feedback request of the server
 * client builds its URL from this one constant.
 */
export const FEEDBACK_API_VERSION = "v1";

/** The version path of the search, events, and filter-values routes. */
export const API_VERSION = "v1";

/** The Relevan API that the server client calls when `apiBaseUrl` is not set. */
export const DEFAULT_API_BASE_URL = "https://api.relevan.dev";

/** The URL of one route of an index: `{apiBaseUrl}/{version}/{orgSlug}/indexes/{indexName}/{route}`. */
export function indexRouteUrl(
  apiBaseUrl: string,
  version: string,
  orgSlug: string,
  indexName: string,
  route: string,
): string {
  let end = apiBaseUrl.length;
  while (end > 0 && apiBaseUrl[end - 1] === "/") {
    end -= 1;
  }
  const base = apiBaseUrl.slice(0, end);
  return `${base}/${version}/${encodeURIComponent(orgSlug)}/indexes/${encodeURIComponent(indexName)}/${route}`;
}
