// InstantSearch.js, headless in Node, against the adapter in server mode, with
// the server handler in between and a fake Relevan API behind it.

import instantsearch from "instantsearch.js";
import { connectHits } from "instantsearch.js/es/connectors";
import { configure } from "instantsearch.js/es/widgets";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createRelevanInstantSearch } from "./instantsearch.js";
import { createRelevanInstantSearchHandler } from "./server-handler.js";
import { API_BASE_URL, FEEDBACK_URL, feedbackBodies, fakeRelevanApi } from "./test-api.js";
import { requestUrl, settle } from "./test-fixtures.js";

type RenderedHits = Parameters<Parameters<typeof connectHits>[0]>[0];

function setup() {
  const api = fakeRelevanApi();
  const handler = createRelevanInstantSearchHandler({
    apiBaseUrl: API_BASE_URL,
    orgSlug: "acme",
    apiKey: "relevan_test_secret", // pragma: allowlist secret
    indexes: ["products"],
    fetch: api,
  });
  const browserFetch = vi.fn<typeof fetch>(async (input, init) =>
    handler(new Request(new URL(requestUrl(input), "https://shop.example.test"), init)),
  );
  const { searchClient, insights } = createRelevanInstantSearch({
    endpoint: "/api/relevan",
    fetch: browserFetch,
  });
  const search = instantsearch({ indexName: "products", searchClient, insights });
  let rendered: RenderedHits | undefined;
  const hits = connectHits((params) => {
    rendered = params;
  });
  search.addWidgets([configure({ query: "shoe" }), hits({})]);
  search.start();
  return { api, search, current: () => rendered };
}

let dispose: (() => void) | undefined;

describe("InstantSearch.js through the server handler", () => {
  afterEach(() => {
    dispose?.();
  });

  it("renders Relevan hits with their queryId and absolute position", async () => {
    const { search, current } = setup();
    dispose = () => {
      search.dispose();
    };
    await settle();

    expect(current()?.items.map((hit) => [hit.objectID, hit.__queryID, hit.__position])).toEqual([
      ["sku-1", "q-1", 1],
      ["sku-2", "q-1", 2],
    ]);
  });

  it("sends a click on a hit to the Relevan feedback route as a 0-based click", async () => {
    const { api, search, current } = setup();
    dispose = () => {
      search.dispose();
    };
    await settle();
    const clicked = current()?.items[1];
    if (clicked !== undefined) {
      current()?.sendEvent("click", clicked, "Hit Clicked");
    }
    await settle();

    expect(FEEDBACK_URL).toBe("https://api.example.test/v1-beta/acme/indexes/products/feedback");
    expect(feedbackBodies(api)).toEqual([
      {
        actionName: "click",
        queryId: "q-1",
        objectId: "sku-2",
        position: 1,
        sessionId: "session-new",
      },
    ]);
  });

  it("sends a conversion from sendEvent with its event name as the label", async () => {
    const { api, search, current } = setup();
    dispose = () => {
      search.dispose();
    };
    await settle();
    const ordered = current()?.items[0];
    if (ordered !== undefined) {
      current()?.sendEvent("conversion", ordered, "Product Ordered");
    }
    await settle();

    expect(feedbackBodies(api)).toEqual([
      {
        actionName: "conversion",
        objectId: "sku-1",
        queryId: "q-1",
        position: 0,
        label: "Product Ordered",
        sessionId: "session-new",
      },
    ]);
  });
});
