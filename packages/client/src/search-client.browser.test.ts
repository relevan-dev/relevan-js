import { beforeEach, describe, expect, it, vi } from "vitest";

import { QUEUE_KEY_PREFIX } from "./collector-queue.js";
import { RelevanError, SESSION_STORAGE_KEY, createRelevanSearchClient } from "./search-client.js";
import { jsonResponse, requestJson, searchHit, searchResponse } from "./test-fixtures.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

describe(createRelevanSearchClient, () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("searches and sends clicks with the session id of the API, and collects nothing", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("doc-1", {})], { queryId: "q-1", sessionId: "s-1" })),
    );
    const client = createRelevanSearchClient({
      ...location,
      fetch: fetchMock,
      integration: "widget/1",
    });

    await client.search({ query: "keys" });
    await client.trackClick({ queryId: "q-1", objectId: "doc-1", position: 0 });

    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("s-1");
    expect(requestJson(fetchMock.mock.calls[1]?.[1])).toEqual({
      actionName: "click",
      queryId: "q-1",
      objectId: "doc-1",
      position: 0,
      sessionId: "s-1",
    });
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({
      "x-relevan-integration": "widget/1",
    });
    expect(Object.keys(localStorage).filter((key) => key.startsWith(QUEUE_KEY_PREFIX))).toEqual([]);
    expect(client).not.toHaveProperty("collector");
  });
});

describe("the filter values of a search client", () => {
  const values = {
    count: 12,
    fields: { brand: { values: [{ value: "Acme", count: 7 }], complete: true } },
    ranges: {},
  };

  it("posts the request to the public filter-values route with the publishable key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(values));
    const client = createRelevanSearchClient({ ...location, fetch: fetchMock });

    await expect(
      client.filterValues?.({ query: "boots", fields: ["brand"], size: 5 }),
    ).resolves.toEqual(values);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.example.test/v1/public/acme/indexes/docs/filter-values");
    expect(init?.headers).toMatchObject({ "x-api-key": "relevan_pub_test" });
    expect(requestJson(init)).toEqual({ query: "boots", fields: ["brand"], size: 5 });
  });

  it("rejects with a RelevanError on an error response", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ message: "Too many requests" }, { status: 429 }),
    );
    const client = createRelevanSearchClient({ ...location, fetch: fetchMock });

    const error: unknown = await client.filterValues?.().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RelevanError);
    expect(error).toMatchObject({ status: 429, message: "Too many requests" });
  });
});

describe("the session of a search client after an Ask AI turn", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("sends the session that another client of the tab kept after it was created", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1", sessionId: "s-ask" })),
    );
    const client = createRelevanSearchClient({ ...location, fetch: fetchMock });
    sessionStorage.setItem(SESSION_STORAGE_KEY, "s-ask");

    await client.search({ query: "keys" });

    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({ sessionId: "s-ask" });
  });
});
