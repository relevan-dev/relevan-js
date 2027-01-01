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

/** A response of the Ask AI route: the parts as an AI SDK UI message stream, one SSE event each. */
export function askStreamResponse(parts: unknown[], requestId = "q-ask"): Response {
  const text = `${parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join("")}data: [DONE]\n\n`;
  return new Response(text, {
    headers: {
      "content-type": "text/event-stream",
      "x-vercel-ai-ui-message-stream": "v1",
      "x-request-id": requestId,
    },
  });
}

/** The parts of one answered turn: the text, then a citation of each result. */
export function answerParts(
  text: string,
  citations: {
    ref: number;
    objectId: string;
    queryId: string;
    position: number;
    url: string | null;
    title: string;
  }[],
  metadata: { turnId?: string; sessionId?: string } = {},
): unknown[] {
  const ids = {
    conversationId: "c-1",
    turnId: metadata.turnId ?? "t-1",
    sessionId: metadata.sessionId ?? "s-1",
  };
  return [
    { type: "start", messageMetadata: ids },
    { type: "text-start", id: "answer" },
    { type: "text-delta", id: "answer", delta: text },
    { type: "text-end", id: "answer" },
    ...citations.flatMap((citation) =>
      citation.url === null
        ? []
        : [
            {
              type: "source-url",
              sourceId: String(citation.ref),
              url: citation.url,
              title: citation.title,
            },
          ],
    ),
    { type: "data-relevan-citations", data: citations },
    {
      type: "finish",
      messageMetadata: { ...ids, outcome: citations.length > 0 ? "answered" : "no_answer" },
    },
  ];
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

/** Waits out a debounce, so a test can show that no search ran. */
export async function wait(ms: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
