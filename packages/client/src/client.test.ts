import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RelevanError, SESSION_STORAGE_KEY, createRelevanClient } from "./client.js";
import { jsonResponse, requestJson, searchHit, searchResponse } from "./test-fixtures.js";
import { VERSION } from "./version.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => {
      values.clear();
    },
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

function requestBody(fetchMock: Mock<typeof fetch>, call: number): unknown {
  return requestJson(fetchMock.mock.calls[call]?.[1]);
}

describe(createRelevanClient, () => {
  let storage: Storage;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("sessionStorage", storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts a search with the publishable key and the integration header, and no credentials", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });

    await client.search({ query: "rate limits", size: 5 });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/v1/public/acme/indexes/docs/search",
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        headers: {
          "content-type": "application/json",
          "x-api-key": "relevan_pub_test",
          "x-relevan-integration": `@relevan/react/${VERSION}`,
        },
      }),
    );
    expect(requestBody(fetchMock, 0)).toEqual({ query: "rate limits", size: 5 });
  });

  it("sends the integration that a library on top of the client gives", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1" })),
    );
    const client = createRelevanClient({
      ...location,
      fetch: fetchMock,
      integration: "react/1.2.3",
    });

    await client.search({ query: "rate limits" });
    await client.trackClick({ queryId: "q-1", objectId: "doc-1", position: 0 });

    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ "x-relevan-integration": "react/1.2.3" });
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps the session id of the first response in sessionStorage and sends it on later requests", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1", sessionId: "session-9" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });

    await client.search({ query: "first" });
    await client.search({ query: "second" });

    expect(storage.getItem(SESSION_STORAGE_KEY)).toBe("session-9");
    expect(requestBody(fetchMock, 1)).toEqual({ query: "second", sessionId: "session-9" });
  });

  it("reads the session id that an earlier page stored", async () => {
    storage.setItem(SESSION_STORAGE_KEY, "session-old");
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1", sessionId: "session-old" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });

    await client.search({ query: "first" });

    expect(requestBody(fetchMock, 0)).toEqual({ query: "first", sessionId: "session-old" });
  });

  it("works when the page has no sessionStorage", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });

    await client.search({ query: "first" });
    await client.search({ query: "second" });

    expect(requestBody(fetchMock, 1)).toEqual({ query: "second", sessionId: "session-1" });
  });

  it("returns the results", async () => {
    const response = searchResponse([searchHit("doc-1", { title: "Keys" })], { queryId: "q-1" });
    const client = createRelevanClient({ ...location, fetch: async () => jsonResponse(response) });

    await expect(client.search({ query: "keys" })).resolves.toEqual(response);
  });

  it("rejects with the status and Retry-After of a 429", async () => {
    const fetchMock = async () =>
      jsonResponse(
        { message: "Too many requests" },
        { status: 429, headers: { "retry-after": "30" } },
      );
    const client = createRelevanClient({ ...location, fetch: fetchMock });

    const error: unknown = await client
      .search({ query: "keys" })
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(RelevanError);
    expect(error).toMatchObject({
      status: 429,
      retryAfterSeconds: 30,
      message: "Too many requests",
    });
  });

  it("posts a click with keepalive, the session id, and no source", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1", sessionId: "session-9" })),
    );
    const client = createRelevanClient({ ...location, fetch: fetchMock });
    await client.search({ query: "keys" });

    await client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 1 });

    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://api.example.test/v1/public/acme/indexes/docs/feedback",
      expect.objectContaining({ method: "POST", keepalive: true, credentials: "omit" }),
    );
    expect(requestBody(fetchMock, 1)).toEqual({
      actionName: "click",
      queryId: "q-1",
      objectId: "doc-2",
      position: 1,
      sessionId: "session-9",
    });
  });

  it("never rejects a click when the request fails", async () => {
    const client = createRelevanClient({
      ...location,
      fetch: async () => {
        throw new TypeError("Failed to fetch");
      },
    });

    await expect(
      client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 0 }),
    ).resolves.toBeUndefined();
  });

  it("starts a collector that does nothing when the page renders on a server", () => {
    const fetchMock = vi.fn<typeof fetch>();

    const client = createRelevanClient({ ...location, fetch: fetchMock, collect: true });
    client.collector?.view({ objectId: "doc-1" });
    client.collector?.flush();

    expect(client.collector).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
