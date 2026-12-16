/** Where the public search routes of one index live. */
export interface PublicIndexLocation {
  /** The base URL of the Relevan API, for example `https://api.relevan.dev`. */
  apiBaseUrl: string;
  /** The slug of the organization that owns the index. */
  orgSlug: string;
  /** The name of the index. */
  indexName: string;
}

/** The URL of the public routes of one index: `{apiBaseUrl}/v1/public/{orgSlug}/indexes/{indexName}`. */
export function publicIndexUrl({ apiBaseUrl, orgSlug, indexName }: PublicIndexLocation): string {
  let end = apiBaseUrl.length;
  // A loop, not /\/+$/, which runs in quadratic time on a URL with many slashes.
  while (end > 0 && apiBaseUrl[end - 1] === "/") {
    end -= 1;
  }
  const base = apiBaseUrl.slice(0, end);
  return `${base}/v1/public/${encodeURIComponent(orgSlug)}/indexes/${encodeURIComponent(indexName)}`;
}
