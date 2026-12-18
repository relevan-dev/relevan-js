import type { SearchHit, SearchResponse } from "./types.js";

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

/**
 * A response of the Ask AI route: the parts as an AI SDK UI message stream,
 * one SSE event each, split across chunks so a reader must join them.
 */
export function askStreamResponse(parts: unknown[], requestId = "q-ask"): Response {
  const text = `${parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join("")}data: [DONE]\n\n`;
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let start = 0; start < bytes.length; start += 7) {
        controller.enqueue(bytes.slice(start, start + 7));
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "text/event-stream",
      "x-vercel-ai-ui-message-stream": "v1",
      "x-request-id": requestId,
    },
  });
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
