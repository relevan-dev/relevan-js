import { afterEach, describe, expect, it, vi } from "vitest";

import { RelevanRetriever, createRelevanLangChain } from "./index.js";
import { API, TRACE_QUERY_ID, connection, fakeRelevanApi, searchHit } from "./test-fixtures.js";

describe("the retriever", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns Documents with the metadata keys of the Python retriever", async () => {
    const api = fakeRelevanApi(undefined, { queryIds: [TRACE_QUERY_ID] });
    const retriever = new RelevanRetriever({ ...connection(api), sessionId: "chat-7" });

    const [first, , third] = await retriever.invoke("rotate key");

    expect(first?.id).toBe("doc-1");
    expect(first?.metadata).toEqual({
      id: "doc-1",
      score: 1,
      position: 0,
      explanation: "matched doc-1",
      matched_fields: ["title"],
      matched_terms: ["key"],
      query_id: TRACE_QUERY_ID,
      session_id: "chat-7",
      index: "docs",
      org_id: "acme",
      fields: { title: "Rotate an API key", url: "https://docs.example.test/keys/rotate" },
      title: "Rotate an API key",
      url: "https://docs.example.test/keys/rotate",
    });
    expect(first?.pageContent).toBe(
      "title: Rotate an API key\nurl: https://docs.example.test/keys/rotate",
    );
    expect(third?.metadata.position).toBe(2);
    expect(third?.metadata.url).toBeUndefined();
  });

  it("puts the title field of the index first, and only the content fields when set", async () => {
    const hits = [searchHit("p-1", { body: "Soft velvet.", name: "Velvet chair", price: 120 })];
    const api = fakeRelevanApi(hits, { titleField: "name" });

    const [byTitle] = await new RelevanRetriever(connection(api)).invoke("chair");
    const [byFields] = await new RelevanRetriever({
      ...connection(api),
      contentFields: ["price", "missing"],
    }).invoke("chair");

    expect(byTitle?.pageContent).toBe("name: Velvet chair\nbody: Soft velvet.\nprice: 120");
    expect(byTitle?.metadata.title).toBe("Velvet chair");
    expect(byFields?.pageContent).toBe("price: 120");
  });

  it("sends k, the filters, the partition, and the customer", async () => {
    const api = fakeRelevanApi();
    const filters = [{ field: "lang", value: "en" }];
    const retriever = new RelevanRetriever({
      ...connection(api),
      k: 2,
      filters,
      partition: "tenant-1",
      customerId: "user-9",
    });

    await retriever.invoke("q");

    expect(api.searches()).toEqual([
      { query: "q", size: 2, filters, partition: "tenant-1", customerId: "user-9" },
    ]);
  });

  it("names the session from the thread_id of the config", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanLangChain(connection(api));

    await relevan.retriever().invoke("q", { configurable: { thread_id: "thread-1" } });
    await relevan.retriever({ sessionId: "chat-2" }).invoke("q", {
      configurable: { thread_id: "thread-1" },
    });
    await relevan.retriever().invoke("q", { configurable: { thread_id: "t".repeat(201) } });

    expect(api.searches()).toEqual([
      { query: "q", size: 4, sessionId: "thread-1" },
      { query: "q", size: 4, sessionId: "chat-2" },
      { query: "q", size: 4 },
    ]);
  });

  it("reads the connection and the index from the environment", async () => {
    const api = fakeRelevanApi();
    vi.stubEnv("RELEVAN_API_KEY", "relevan_read_env");
    vi.stubEnv("RELEVAN_ORG", "acme");
    vi.stubEnv("RELEVAN_INDEX", "docs");
    vi.stubEnv("RELEVAN_API_URL", API);

    await new RelevanRetriever({ fetch: api.fetch }).invoke("q");

    expect(api.calls[0]?.url).toBe(`${API}/v1/acme/indexes/docs/search`);
    expect(api.calls[0]?.headers["x-api-key"]).toBe("relevan_read_env");
  });

  it("refuses a k outside 1 to 100, and a missing index on the first search", async () => {
    expect(() => new RelevanRetriever({ k: 0 })).toThrow(RangeError);
    expect(() => new RelevanRetriever({ k: 101 })).toThrow(RangeError);
    vi.stubEnv("RELEVAN_INDEX", "");
    const retriever = new RelevanRetriever({ ...connection(fakeRelevanApi()), index: undefined });
    await expect(retriever.invoke("q")).rejects.toThrow("RELEVAN_INDEX");
  });
});
