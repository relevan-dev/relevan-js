import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClickEvent } from "./types.js";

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

function withoutQueryId(): ClickEvent {
  const event = { queryId: "", objectId: "doc-2", position: 0 };
  Reflect.deleteProperty(event, "queryId");
  return event;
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
          "x-relevan-integration": `js/${VERSION}`,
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

  it.each([400, 403, 500])("reports a click that the API answers with HTTP %i", async (status) => {
    const onClickError = vi.fn<(error: Error, event: unknown) => void>();
    const client = createRelevanClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Refused" }, { status }),
      onClickError,
    });
    const click = { queryId: "q-1", objectId: "doc-2", position: 0 };

    await expect(client.trackClick(click)).resolves.toBeUndefined();

    expect(onClickError).toHaveBeenCalledOnce();
    const [error, event] = onClickError.mock.calls[0] ?? [];
    expect(error).toBeInstanceOf(RelevanError);
    expect(error).toMatchObject({ status, message: "Refused" });
    expect(event).toEqual(click);
  });

  it("reports a click whose request fails", async () => {
    const onClickError = vi.fn<(error: Error) => void>();
    const failure = new TypeError("Failed to fetch");
    const client = createRelevanClient({
      ...location,
      fetch: async () => {
        throw failure;
      },
      onClickError,
    });

    await client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 0 });

    expect(onClickError).toHaveBeenCalledWith(failure, expect.anything());
  });

  it("warns on the console about a failed click when no onClickError is given", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    const client = createRelevanClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Origin not allowed" }, { status: 403 }),
    });

    await client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 0 });

    expect(warn).toHaveBeenCalledWith("Origin not allowed");
    warn.mockRestore();
  });

  it("does not report a click that the API records", async () => {
    const onClickError = vi.fn<(error: Error) => void>();
    const client = createRelevanClient({
      ...location,
      fetch: async () => jsonResponse({ accepted: 1 }),
      onClickError,
    });

    await client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 0 });

    expect(onClickError).not.toHaveBeenCalled();
  });

  it("never rejects a click when onClickError throws", async () => {
    const client = createRelevanClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Refused" }, { status: 500 }),
      onClickError: () => {
        throw new Error("handler failed");
      },
    });

    await expect(
      client.trackClick({ queryId: "q-1", objectId: "doc-2", position: 0 }),
    ).resolves.toBeUndefined();
  });

  it.each([
    { queryId: "", objectId: "doc-2", position: 0 },
    withoutQueryId(),
    { queryId: "q-1", objectId: "doc-2", position: -1 },
    { queryId: "q-1", objectId: "doc-2", position: 1.5 },
    { queryId: "q-1", objectId: "doc-2", position: Number.NaN },
  ])("does not send the click %o and reports it", async (click) => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ accepted: 1 }));
    const onClickError = vi.fn<(error: Error, event: ClickEvent) => void>();
    const client = createRelevanClient({ ...location, fetch: fetchMock, onClickError });

    await expect(client.trackClick(click)).resolves.toBeUndefined();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(onClickError).toHaveBeenCalledOnce();
    const [error, event] = onClickError.mock.calls[0] ?? [];
    expect(error?.message).toContain("click was not sent");
    expect(event).toBe(click);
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
