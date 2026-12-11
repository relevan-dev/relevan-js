import type { SearchHit, SearchResponse } from "@relevan-dev/client";

/** A search hit with the fields the API always sends. */
export function searchHit(id: string, document: Record<string, unknown>): SearchHit {
  return { id, score: 1, document, explanation: "", matchedFields: [], matchedTerms: [] };
}

/** A search response with the given hits. */
export function searchResponse(
  hits: SearchHit[],
  context: { queryId: string; sessionId?: string },
): SearchResponse {
  return {
    results: hits,
    searchContext: {
      queryId: context.queryId,
      sessionId: context.sessionId ?? "session-1",
      totalHits: hits.length,
    },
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

/** The `query` of the JSON body of a search call. */
export function requestQuery(init: RequestInit | undefined): string | undefined {
  const body = requestJson(init);
  return typeof body === "object" &&
    body !== null &&
    "query" in body &&
    typeof body.query === "string"
    ? body.query
    : undefined;
}
