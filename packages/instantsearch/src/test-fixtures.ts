import type { SearchHit, SearchResponse } from "@relevan-dev/client";

/** A search hit with the fields the API always sends. */
export function searchHit(
  id: string,
  document: Record<string, unknown>,
  matchedTerms: string[] = [],
): SearchHit {
  return { id, score: 1, document, explanation: "", matchedFields: [], matchedTerms };
}

/** A search response with the given hits. */
export function searchResponse(
  hits: SearchHit[],
  context: { queryId: string; sessionId?: string; totalHits?: number },
): SearchResponse {
  return {
    results: hits,
    searchContext: {
      queryId: context.queryId,
      sessionId: context.sessionId ?? "session-1",
      totalHits: context.totalHits ?? hits.length,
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

/** The header of a fetch call. */
export function requestHeader(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name);
}

/** Two products, as the fake Relevan API returns them. */
export const PRODUCTS = [
  searchHit("sku-1", { title: "Red running shoe", brand: "Acme", price: 80 }, ["shoe"]),
  searchHit("sku-2", { title: "Blue trail shoe", brand: "Zenith", price: 120 }, ["shoe"]),
];

/** A filter-values result for the products. */
export const PRODUCT_VALUES = {
  count: 2,
  fields: {
    brand: {
      values: [
        { value: "Acme", count: 1 },
        { value: "Zenith", count: 1 },
      ],
      otherCount: 0,
      total: 2,
      missing: 0,
      distinct: 2,
      complete: true,
    },
  },
  ranges: { price: { min: 80, max: 120, total: 2, missing: 0 } },
};

/** Resolves after pending promises and timers of a render. */
export async function settle(milliseconds = 50): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
  await new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
