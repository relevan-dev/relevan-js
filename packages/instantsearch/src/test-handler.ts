import { vi } from "vitest";

import { jsonResponse, requestJson } from "./test-fixtures.js";

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isFeedbackPost(body: unknown): body is { action: "feedback"; events: unknown } {
  return (
    typeof body === "object" && body !== null && "action" in body && body.action === "feedback"
  );
}

/** The answer of the server handler to a search for `shoe`. */
const SEARCH_ANSWER = {
  sessionId: "session-1",
  results: [
    {
      hits: [
        {
          objectID: "sku-1",
          title: "Red running shoe",
          brand: "Acme",
          price: 80,
          _highlightResult: {},
        },
        {
          objectID: "sku-2",
          title: "Blue trail shoe",
          brand: "Zenith",
          price: 120,
          _highlightResult: {},
        },
      ],
      nbHits: 2,
      page: 0,
      nbPages: 1,
      hitsPerPage: 20,
      processingTimeMS: 0,
      exhaustiveNbHits: true,
      query: "shoe",
      params: "",
      index: "products",
      queryID: "q-1",
    },
  ],
};

/** A fake of the server handler, as the browser fetches it: it answers searches, and takes feedback. */
export function fakeHandler() {
  return vi.fn<typeof fetch>(async (_input, init) =>
    Promise.resolve(
      isFeedbackPost(requestJson(init))
        ? jsonResponse({ accepted: 1 }, { status: 202 })
        : jsonResponse(SEARCH_ANSWER),
    ),
  );
}

/** The feedback bodies that the browser posted to the handler. */
export function feedbackPosts(fetchMock: ReturnType<typeof fakeHandler>): unknown[] {
  return fetchMock.mock.calls.map(([, init]) => requestJson(init)).filter(isFeedbackPost);
}

/** The feedback events that the browser posted to the handler. */
export function feedbackEvents(fetchMock: ReturnType<typeof fakeHandler>): unknown[] {
  return feedbackPosts(fetchMock).flatMap((body) =>
    isFeedbackPost(body) && isUnknownArray(body.events) ? body.events : [],
  );
}
