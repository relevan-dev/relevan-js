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
  const base = apiBaseUrl.replace(/\/+$/, "");
  return `${base}/v1/public/${encodeURIComponent(orgSlug)}/indexes/${encodeURIComponent(indexName)}`;
}
