// InstantSearch.js with its `hits` widget, in Chromium. A reader's click on a
// hit sends feedback with no code from the developer.

import { configure, hits, instantsearch, refinementList } from "instantsearch.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { createRelevanInstantSearch } from "./instantsearch.js";
import {
  PRODUCTS,
  PRODUCT_VALUES,
  jsonResponse,
  requestHeader,
  requestJson,
  requestUrl,
  searchResponse,
  settle,
} from "./test-fixtures.js";
import { fakeHandler, feedbackPosts } from "./test-handler.js";
import { VERSION } from "./version.js";

const ENDPOINT = "/api/relevan";
const PUBLIC_BASE = "https://api.example.test/v1/public/acme/indexes/products";

function mount(options: Parameters<typeof createRelevanInstantSearch>[0]) {
  const container = document.createElement("div");
  document.body.append(container);
  const { searchClient, insights } = createRelevanInstantSearch(options);
  const search = instantsearch({ indexName: "products", searchClient, insights });
  search.addWidgets([
    configure({ query: "shoe" }),
    hits({
      container,
      templates: { item: (hit, { html }) => html`<span>${String(hit["title"])}</span>` },
    }),
  ]);
  search.start();
  return () => {
    search.dispose();
    container.remove();
  };
}

let unmount: (() => void) | undefined;

function resetPage() {
  localStorage.clear();
  sessionStorage.clear();
}

function unmountWidgets() {
  unmount?.();
  unmount = undefined;
}

describe("the hits widget of InstantSearch.js, in server mode", () => {
  beforeEach(resetPage);
  afterEach(unmountWidgets);

  it("posts a click on a hit to the handler with its queryId and 0-based position", async () => {
    const fetchMock = fakeHandler();
    unmount = mount({ endpoint: ENDPOINT, fetch: fetchMock });
    await page.getByText("Blue trail shoe").click();
    await settle();

    expect(feedbackPosts(fetchMock)).toEqual([
      {
        action: "feedback",
        indexName: "products",
        sessionId: "session-1",
        events: [{ actionName: "click", queryId: "q-1", objectId: "sku-2", position: 1 }],
      },
    ]);
  });

  it("labels its requests and loads no Algolia script", async () => {
    const fetchMock = fakeHandler();
    unmount = mount({ endpoint: ENDPOINT, fetch: fetchMock });
    await page.getByText("Red running shoe").click();
    await settle();

    expect(
      fetchMock.mock.calls.map(([input, init]) => [
        requestUrl(input),
        requestHeader(init, "x-relevan-integration"),
      ]),
    ).toEqual([
      [ENDPOINT, `instantsearch/${VERSION}`],
      [ENDPOINT, `instantsearch/${VERSION}`],
    ]);
    expect(document.querySelector('script[src*="search-insights"]')).toBeNull();
  });
});

describe("the hits widget of InstantSearch.js, with a publishable key", () => {
  beforeEach(resetPage);
  afterEach(unmountWidgets);

  it("sends a click on a hit to the public feedback route", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) =>
      requestUrl(input).endsWith("/search")
        ? jsonResponse(searchResponse(PRODUCTS, { queryId: "q-pub" }))
        : jsonResponse({ message: "ok" }),
    );
    unmount = mount({
      apiBaseUrl: "https://api.example.test",
      orgSlug: "acme",
      indexName: "products",
      publishableKey: "relevan_pub_test",
      fetch: fetchMock,
    });
    await page.getByText("Red running shoe").click();
    await settle();

    const feedback = fetchMock.mock.calls.find(
      ([input]) => requestUrl(input) === `${PUBLIC_BASE}/feedback`,
    );
    expect(requestJson(feedback?.[1])).toMatchObject({
      actionName: "click",
      queryId: "q-pub",
      objectId: "sku-1",
      position: 0,
    });
    expect(requestHeader(feedback?.[1], "x-relevan-integration")).toBe(`instantsearch/${VERSION}`);
  });

  it("shows facet counts from the public filter-values route, asked after the search", async () => {
    const order: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = requestUrl(input);
      order.push(url.slice(PUBLIC_BASE.length));
      if (url.endsWith("/search")) {
        return jsonResponse(searchResponse(PRODUCTS, { queryId: "q-pub" }));
      }
      return url.endsWith("/filter-values")
        ? jsonResponse(PRODUCT_VALUES)
        : jsonResponse({ message: "ok" });
    });
    const container = document.createElement("div");
    document.body.append(container);
    const { searchClient, insights } = createRelevanInstantSearch({
      apiBaseUrl: "https://api.example.test",
      orgSlug: "acme",
      indexName: "products",
      publishableKey: "relevan_pub_test",
      fetch: fetchMock,
    });
    const search = instantsearch({ indexName: "products", searchClient, insights });
    search.addWidgets([
      configure({ query: "shoe" }),
      refinementList({ container, attribute: "brand" }),
    ]);
    search.start();
    unmount = () => {
      search.dispose();
      container.remove();
    };

    await expect.element(page.getByText("Zenith")).toBeVisible();

    const values = fetchMock.mock.calls.find(
      ([input]) => requestUrl(input) === `${PUBLIC_BASE}/filter-values`,
    );
    expect(requestHeader(values?.[1], "x-api-key")).toBe("relevan_pub_test");
    expect(requestJson(values?.[1])).toMatchObject({ query: "shoe", fields: ["brand"] });
    expect(order.filter((path) => path === "/search" || path === "/filter-values")).toEqual([
      "/search",
      "/filter-values",
    ]);
  });
});
