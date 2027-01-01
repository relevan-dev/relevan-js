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

/** A Relevan API that answers each search with `hits` and each feedback with 202, and records the calls. */
export function fakeRelevanApi(
  hits: SearchHit[],
  context = { queryId: "q-1", sessionId: "s-api" },
) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const text = init?.body ? await new Response(init.body).text() : "";
    calls.push({ url, headers, body: text === "" ? undefined : JSON.parse(text) });
    if (url.endsWith("/search")) {
      return jsonResponse(searchResponse(hits, context));
    }
    return jsonResponse({ message: "Feedback accepted" }, { status: 202 });
  };
  return { calls, fetch: fetchMock };
}

/** Waits out a debounce, so a test can show that no search ran. */
export async function wait(ms: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
