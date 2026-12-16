import { afterEach, describe, expect, it, vi } from "vitest";

import { createRelevanAI } from "./index.js";
import { API, fakeRelevanApi, searchHit } from "./test-fixtures.js";

const execution = { toolCallId: "c1", messages: [], context: {} };

describe("the search tool", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("applies the fixed filters and partition, and caps the size", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanAI({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "k",
      index: "docs",
      fetch: api.fetch,
      size: 3,
      filters: [{ field: "lang", value: "en" }],
      partition: "tenant-1",
    });
    const { relevanSearch } = relevan.tools();
    await relevanSearch.execute?.({ query: "a", size: 50 }, execution);
    await relevanSearch.execute?.({ query: "b", size: 2 }, execution);
    expect(api.searches()).toEqual([
      { query: "a", size: 3, filters: [{ field: "lang", value: "en" }], partition: "tenant-1" },
      // The second search continues the session that the first one started.
      {
        query: "b",
        size: 2,
        filters: [{ field: "lang", value: "en" }],
        partition: "tenant-1",
        sessionId: "s-api",
      },
    ]);
  });

  it("gives the model the chosen fields, cut short, with the url and title", async () => {
    const api = fakeRelevanApi([
      searchHit("p-1", {
        name: "Boots",
        link: "https://shop.example.test/p-1",
        body: "x".repeat(30),
        secret: 1,
      }),
    ]);
    const relevan = createRelevanAI({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "k",
      index: "docs",
      fetch: api.fetch,
      fields: ["name", "body"],
      maxFieldLength: 10,
    });
    const output = await relevan.tools().relevanSearch.execute?.({ query: "boots" }, execution);
    expect(output).toEqual({
      index: "docs",
      queryId: "q-1",
      totalHits: 1,
      results: [
        {
          id: "p-1",
          position: 0,
          url: "https://shop.example.test/p-1",
          title: "Boots",
          document: { name: "Boots", body: `${"x".repeat(10)}…` },
        },
      ],
    });
  });

  it("reads the key, the organization, the API, and the index from the environment", async () => {
    const api = fakeRelevanApi();
    vi.stubEnv("RELEVAN_API_KEY", "relevan_env_key");
    vi.stubEnv("RELEVAN_ORG", "acme");
    vi.stubEnv("RELEVAN_API_URL", API);
    vi.stubEnv("RELEVAN_INDEX", "docs");
    const relevan = createRelevanAI({ fetch: api.fetch });
    await relevan.tools().relevanSearch.execute?.({ query: "a" }, execution);
    expect(api.calls[0]?.url).toBe(`${API}/v1/acme/indexes/docs/search`);
    expect(api.calls[0]?.headers["x-api-key"]).toBe("relevan_env_key");
  });

  it("can be created before the environment is set, and names the missing variable", async () => {
    vi.stubEnv("RELEVAN_API_KEY", "");
    const relevan = createRelevanAI({ index: "docs" });
    await expect(
      relevan.tools().relevanSearch.execute?.({ query: "a" }, execution),
    ).rejects.toThrow("RELEVAN_API_KEY");
  });
});

describe("the feedback tool", () => {
  it("tells the model when a search was judged already", async () => {
    const api = fakeRelevanApi(undefined, { feedbackStatus: 409 });
    const relevan = createRelevanAI({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "k",
      index: "docs",
      fetch: api.fetch,
    });
    const output = await relevan
      .tools()
      .relevanFeedback.execute?.({ queryId: "q-1", grade: 0 }, execution);
    expect(output).toEqual({
      recorded: false,
      message: "This search was judged already. Judge each queryId once.",
    });
  });

  it("marks every event of a test run as eval", async () => {
    const api = fakeRelevanApi();
    const relevan = createRelevanAI({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "k",
      index: "docs",
      fetch: api.fetch,
      source: "eval",
    });
    await relevan
      .tools()
      .relevanFeedback.execute?.(
        { queryId: "q-1", grade: 1, description: "Half of it." },
        execution,
      );
    await relevan.reportConversion({ label: "signup", sessionId: "s" });
    expect(api.feedback()).toEqual([
      {
        actionName: "search_judgment",
        queryId: "q-1",
        grade: 1,
        description: "Half of it.",
        source: "eval",
      },
      { actionName: "conversion", label: "signup", sessionId: "s", source: "eval" },
    ]);
  });
});
