import { beforeEach, describe, expect, it, vi } from "vitest";

import { QUEUE_KEY_PREFIX } from "./collector-queue.js";
import { SESSION_STORAGE_KEY, createRelevanSearchClient } from "./search-client.js";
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
