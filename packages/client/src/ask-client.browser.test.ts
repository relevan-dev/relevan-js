import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRelevanAskClient, relevanAskTransport } from "./ask-client.js";
import { createRelevanCollector } from "./collector.js";
import { INTEGRATION_HEADER_VALUE, SESSION_STORAGE_KEY } from "./search-client.js";
import { askStreamResponse, jsonResponse, requestJson, requestUrl } from "./test-fixtures.js";

const location = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "docs",
  publishableKey: "relevan_pub_test",
};

const citation = {
  ref: 1,
  objectId: "doc-1",
  queryId: "q-1",
  position: 0,
  url: "https://acme.test/docs/agent",
  title: "Agent",
};

const answerParts = [
  { type: "start", messageMetadata: { conversationId: "c-1", turnId: "t-1", sessionId: "s-new" } },
  { type: "text-start", id: "answer" },
  { type: "text-delta", id: "answer", delta: "Install it [1]\\: " },
  { type: "text-delta", id: "answer", delta: "done." },
  { type: "text-end", id: "answer" },
  { type: "source-url", sourceId: "1", url: citation.url, title: citation.title },
  { type: "data-relevan-citations", data: [citation, { ref: "bad" }] },
  {
    type: "finish",
    messageMetadata: { conversationId: "c-1", turnId: "t-1", outcome: "answered" },
  },
];

const question = {
  id: "m-1",
  role: "user" as const,
  parts: [{ type: "text" as const, text: "How?" }],
};

describe(createRelevanAskClient, () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("streams a turn, sends the stored session, and keeps the session of the answer", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, "s-old");
    const fetchMock = vi.fn<typeof fetch>(async () => askStreamResponse(answerParts, "q-1"));
    const client = createRelevanAskClient({
      ...location,
      fetch: fetchMock,
      integration: "react/1",
    });
    const updates: string[] = [];

    const turn = await client.ask({
      conversationId: "c-1",
      messages: [question],
      onUpdate: (next) => updates.push(next.text),
    });

    expect(requestUrl(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(
      "https://api.example.test/v1/public/acme/indexes/docs/ask",
    );
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toEqual({
      id: "c-1",
      messages: [question],
      sessionId: "s-old",
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      credentials: "omit",
      headers: { "x-api-key": "relevan_pub_test", "x-relevan-integration": "react/1" },
    });
    expect(turn).toEqual({
      text: "Install it [1]\\: done.",
      citations: [citation],
      results: [],
      metadata: { conversationId: "c-1", turnId: "t-1", sessionId: "s-new", outcome: "answered" },
      requestId: "q-1",
      done: true,
    });
    expect(updates).toContain("Install it [1]\\: ");
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("s-new");
  });

  it("sends the session of a collector, and leaves the stored session alone", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) =>
      requestUrl(input).endsWith("/ask") ? askStreamResponse(answerParts) : jsonResponse({}),
    );
    const collector = createRelevanCollector({ ...location, fetch: fetchMock });
    const client = createRelevanAskClient({ ...location, fetch: fetchMock, collector });

    await client.ask({ conversationId: "c-1", messages: [question] });

    const sent = requestJson(
      fetchMock.mock.calls.find(([input]) => requestUrl(input).endsWith("/ask"))?.[1],
    );
    expect(sent).toMatchObject({ sessionId: collector.getIds().session_id });
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    collector.stop();
  });

  it("rejects with the status and message of an error response", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: async () => jsonResponse({ message: "Not Found" }, { status: 404 }),
    });

    await expect(client.ask({ conversationId: "c-1", messages: [question] })).rejects.toMatchObject(
      {
        name: "RelevanError",
        status: 404,
        message: "Not Found",
      },
    );
  });

  it("ends a turn whose stream stops before the finish part", async () => {
    const client = createRelevanAskClient({
      ...location,
      fetch: async () => askStreamResponse(answerParts.slice(0, 3)),
    });

    const turn = await client.ask({ conversationId: "c-1", messages: [question] });

    expect(turn).toMatchObject({ text: "Install it [1]\\: ", done: true });
  });

  it("rates an answer on the ask feedback route, and never rejects", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: "accepted" }, { status: 202 }),
    );
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });

    await expect(client.rate({ turnId: "t-1", queryId: "q-1", rating: "down" })).resolves.toBe(
      true,
    );

    expect(requestUrl(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(
      "https://api.example.test/v1/public/acme/indexes/docs/ask/feedback",
    );
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toEqual({
      turnId: "t-1",
      queryId: "q-1",
      rating: "down",
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      keepalive: true,
      headers: {
        "x-api-key": "relevan_pub_test",
        "x-relevan-integration": INTEGRATION_HEADER_VALUE,
      },
    });

    const failing = createRelevanAskClient({
      ...location,
      fetch: async () => Promise.reject(new Error("offline")),
    });
    await expect(failing.rate({ turnId: "t-1", queryId: "q-1", rating: "up" })).resolves.toBe(
      false,
    );
  });

  it("keeps the index and the label of a result of another index", async () => {
    const blogPost = { ...citation, ref: 2, queryId: "q-blog", indexName: "blog", source: "Blog" };
    const parts = answerParts.map((part) =>
      part.type === "data-relevan-citations" ? { ...part, data: [citation, blogPost] } : part,
    );
    const client = createRelevanAskClient({
      ...location,
      fetch: async () => askStreamResponse(parts),
    });

    const turn = await client.ask({ conversationId: "c-1", messages: [question] });

    expect(turn.citations).toEqual([citation, blogPost]);
  });

  it("sends a click to the feedback route of the index of the result, with the key of the client", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: "accepted" }, { status: 202 }),
    );
    const client = createRelevanAskClient({ ...location, fetch: fetchMock });

    await client.trackClick({
      queryId: "q-blog",
      objectId: "post-1",
      position: 2,
      indexName: "blog",
    });
    await client.trackClick({ queryId: "q-1", objectId: "doc-1", position: 0 });

    expect(fetchMock.mock.calls.map(([input]) => requestUrl(input))).toEqual([
      "https://api.example.test/v1/public/acme/indexes/blog/feedback",
      "https://api.example.test/v1/public/acme/indexes/docs/feedback",
    ]);
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toEqual({
      actionName: "click",
      queryId: "q-blog",
      objectId: "post-1",
      position: 2,
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { "x-api-key": "relevan_pub_test" },
    });
  });
});

describe(relevanAskTransport, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("gives the route, the headers, and the session, and keeps the session of the answer", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, "s-old");
    const fetchMock = vi.fn<typeof fetch>(async () => askStreamResponse(answerParts));
    const transport = relevanAskTransport({ ...location, fetch: fetchMock, partition: "tenant-1" });

    expect(transport.api).toBe("https://api.example.test/v1/public/acme/indexes/docs/ask");
    expect(transport.headers).toMatchObject({ "x-api-key": "relevan_pub_test" });
    expect(transport.credentials).toBe("omit");
    expect(transport.body()).toEqual({ sessionId: "s-old", partition: "tenant-1" });

    const response = await transport.fetch(transport.api, { method: "POST", body: "{}" });
    const text = await response.text();

    expect(text).toContain('"turnId":"t-1"');
    await vi.waitFor(() => {
      expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("s-new");
    });
    expect(transport.body()).toEqual({ sessionId: "s-new", partition: "tenant-1" });
  });
});
