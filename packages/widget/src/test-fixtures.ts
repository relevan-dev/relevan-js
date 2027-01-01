// Fixtures of the widget tests. Not part of the build.

import type { SearchHit, SearchResponse } from "@relevan-dev/client";

export const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

export const INDEX_URL = "https://api.example.test/v1/public/acme/indexes/docs";
export const SEARCH_URL = `${INDEX_URL}/search`;
export const FEEDBACK_URL = `${INDEX_URL}/feedback`;
export const EVENTS_URL = `${INDEX_URL}/events`;

/** A search hit with the fields the API always sends. */
export function searchHit(
  id: string,
  document: Record<string, unknown>,
  highlights?: Record<string, string[]>,
): SearchHit {
  return {
    id,
    score: 1,
    document,
    ...(highlights === undefined ? {} : { highlights }),
    explanation: "",
    matchedFields: [],
    matchedTerms: [],
  };
}

/** A search response with the given hits. */
export function searchResponse(hits: SearchHit[], queryId: string): SearchResponse {
  return {
    results: hits,
    searchContext: { queryId, sessionId: "session-1", totalHits: hits.length },
  };
}

/** A JSON response, as `fetch` returns it. */
export function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

/** The URL of a fetch call. */
export function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : input.toString();
}

/** The JSON body of a fetch call. */
export function requestJson(init: RequestInit | undefined): unknown {
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
}

/** One header of a fetch call. */
export function requestHeader(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name);
}

/** Waits out a debounce, so a test can show that no search ran. */
export async function wait(ms: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
