import { describe, expect, it, vi } from "vitest";

import { createRelevanInstantSearchHandler } from "./server-handler.js";
import {
  API_BASE_URL,
  FEEDBACK_URL,
  FILTER_VALUES_URL,
  SEARCH_URL,
  feedbackBodies,
  fakeRelevanApi,
} from "./test-api.js";
import { requestHeader, requestJson, requestUrl } from "./test-fixtures.js";
import { VERSION } from "./version.js";

function setup(
  options: { browserConversions?: boolean; cookies?: boolean; facetDebounceMs?: number } = {},
) {
  const api = fakeRelevanApi();
  const handler = createRelevanInstantSearchHandler({
    apiBaseUrl: API_BASE_URL,
    orgSlug: "acme",
    apiKey: "relevan_test_secret", // pragma: allowlist secret
    indexes: ["products"],
    fetch: api,
    customerId: () => "user-7",
    onWarning: vi.fn(),
    ...options,
  });
  return { api, handler };
}

function post(body: unknown, cookie?: string): Request {
  return new Request("https://shop.example.test/api/relevan", {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie === undefined ? {} : { cookie }) },
    body: JSON.stringify(body),
  });
}

const SEARCH = {
  action: "search",
  requests: [
    { indexName: "products", params: { query: "shoe", hitsPerPage: 20, facets: ["brand"] } },
  ],
};

describe(createRelevanInstantSearchHandler, () => {
  it("answers a search with hits, the queryId, facets, and a session cookie", async () => {
    const { api, handler } = setup();
    const response = await handler(post(SEARCH));
    const body: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      sessionId: "session-new",
      results: [{ queryID: "q-1", nbHits: 2, facets: { brand: { Acme: 1, Zenith: 1 } } }],
    });
    expect(response.headers.get("set-cookie")).toMatch(
      /^relevan_sid=session-new; Max-Age=1800; Path=\/; HttpOnly; SameSite=Lax; Secure$/,
    );
    expect(api.mock.calls.map(([input]) => requestUrl(input))).toContain(FILTER_VALUES_URL);
  });

  it("asks for facet counts with the query, after the search answered", async () => {
    const { api, handler } = setup();
    await handler(post(SEARCH));

    const urls = api.mock.calls.map(([input]) => requestUrl(input));
    expect(urls.indexOf(FILTER_VALUES_URL)).toBeGreaterThan(urls.indexOf(SEARCH_URL));
    const values = api.mock.calls.find(([input]) => requestUrl(input) === FILTER_VALUES_URL);
    expect(requestJson(values?.[1])).toEqual({ query: "shoe", fields: ["brand"], size: 10 });
  });

  it("skips the facet counts of a search of the session that a newer search replaced", async () => {
    const { api, handler } = setup({ facetDebounceMs: 200 });
    const typed = (query: string) => ({
      ...SEARCH,
      sessionId: "session-7",
      requests: [{ indexName: "products", params: { query, hitsPerPage: 20, facets: ["brand"] } }],
    });

    await handler(post(typed("sh")));
    const replaced = handler(post(typed("sho")));
    const latest = handler(post(typed("shoe")));
    const replacedBody: unknown = await (await replaced).json();
    const latestBody: unknown = await (await latest).json();

    const queries = api.mock.calls
      .filter(([input]) => requestUrl(input) === FILTER_VALUES_URL)
      .map(([, init]) => requestJson(init))
      .map((body) =>
        typeof body === "object" && body !== null && "query" in body ? body.query : "",
      );
    expect(queries).toEqual(["sh", "shoe"]);
    expect(replacedBody).toMatchObject({ results: [{ facets: { brand: { Acme: 1 } } }] });
    expect(latestBody).toMatchObject({ results: [{ facets: { brand: { Acme: 1 } } }] });
  });

  it("names the package in the integration header of every Relevan call", async () => {
    const { api, handler } = setup();
    await handler(post(SEARCH));

    const labels = api.mock.calls.map(([, init]) => requestHeader(init, "x-relevan-integration"));
    expect(labels).toEqual([`instantsearch/${VERSION}`, `instantsearch/${VERSION}`]);
  });

  it("refuses an index that is not in indexes", async () => {
    const { api, handler } = setup();
    const response = await handler(
      post({ action: "search", requests: [{ indexName: "secrets", params: { query: "x" } }] }),
    );

    expect(response.status).toBe(403);
    expect(api).not.toHaveBeenCalled();
  });

  it("sends a click as feedback on the feedback path, with the session and the customer", async () => {
    const { api, handler } = setup();
    const response = await handler(
      post({
        action: "feedback",
        indexName: "products",
        sessionId: "session-9",
        events: [{ actionName: "click", queryId: "q-1", objectId: "sku-2", position: 1 }],
      }),
    );

    expect(response.status).toBe(202);
    expect(feedbackBodies(api)).toEqual([
      {
        actionName: "click",
        queryId: "q-1",
        objectId: "sku-2",
        position: 1,
        sessionId: "session-9",
        customerId: "user-7",
      },
    ]);
    expect(response.headers.get("set-cookie")).toContain(
      `relevan_clicks=${encodeURIComponent('[["sku-2","q-1"]]')}`,
    );
  });

  it("sends a browser conversion, unless browserConversions is off", async () => {
    const conversion = {
      action: "feedback",
      indexName: "products",
      events: [
        { actionName: "conversion", objectId: "sku-1", queryId: "q-1", label: "Product Ordered" },
      ],
    };
    const on = setup();
    const off = setup({ browserConversions: false });
    await on.handler(post(conversion));
    await off.handler(post(conversion));

    expect(feedbackBodies(on.api)).toEqual([
      {
        actionName: "conversion",
        objectId: "sku-1",
        queryId: "q-1",
        label: "Product Ordered",
        customerId: "user-7",
      },
    ]);
    expect(feedbackBodies(off.api)).toEqual([]);
  });

  it("drops malformed feedback events", async () => {
    const { api, handler } = setup();
    await handler(
      post({
        action: "feedback",
        indexName: "products",
        events: [{ actionName: "click", objectId: "sku-1" }, { actionName: "view" }],
      }),
    );

    expect(feedbackBodies(api)).toEqual([]);
  });

  it("rejects a GET and a body that is not JSON", async () => {
    const { handler } = setup();

    expect((await handler(new Request("https://shop.example.test/api/relevan"))).status).toBe(405);
    expect(
      (
        await handler(
          new Request("https://shop.example.test/api/relevan", { method: "POST", body: "nope" }),
        )
      ).status,
    ).toBe(400);
  });
});

describe("reportConversion", () => {
  it("finds the clicked search and the session in the cookies of the request", async () => {
    const { api, handler } = setup();
    const cookie = `relevan_sid=session-9; relevan_clicks=${encodeURIComponent('[["sku-2","q-1"]]')}`;
    const taken = await handler.reportConversion(post({}, cookie), {
      objectId: "sku-2",
      label: "purchase",
    });

    expect(taken).toBe(true);
    expect(api.mock.calls[0]?.[0]).toBe(FEEDBACK_URL);
    expect(requestJson(api.mock.calls[0]?.[1])).toEqual({
      actionName: "conversion",
      label: "purchase",
      objectId: "sku-2",
      queryId: "q-1",
      sessionId: "session-9",
      customerId: "user-7",
    });
  });

  it("uses the last click when no objectId is given, and reads a bare Cookie header", async () => {
    const { api, handler } = setup();
    const cookie = `relevan_clicks=${encodeURIComponent('[["sku-1","q-2"],["sku-2","q-1"]]')}`;
    await handler.reportConversion(cookie, { label: "signup" });

    expect(requestJson(api.mock.calls[0]?.[1])).toEqual({
      actionName: "conversion",
      label: "signup",
      objectId: "sku-1",
      queryId: "q-2",
    });
  });

  it("sends nothing and resolves to false with no way to tie the conversion to a search", async () => {
    const { api, handler } = setup();

    await expect(handler.reportConversion(null, { label: "signup" })).resolves.toBe(false);
    expect(api).not.toHaveBeenCalled();
  });

  it("resolves to false when Relevan refuses the conversion", async () => {
    const { handler } = setup();

    await expect(
      handler.reportConversion(null, { indexName: "other", sessionId: "s" }),
    ).resolves.toBe(false);
  });
});
