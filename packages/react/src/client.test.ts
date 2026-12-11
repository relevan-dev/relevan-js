import { describe, expect, it, vi } from "vitest";

import { INTEGRATION_HEADER_VALUE, createRelevanClient } from "./client.js";
import { jsonResponse, searchResponse } from "./test-fixtures.js";
import { VERSION } from "./version.js";

describe(createRelevanClient, () => {
  it("names this package in the integration header", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([], { queryId: "q-1" })),
    );
    const client = createRelevanClient({
      apiBaseUrl: "https://api.example.test",
      orgSlug: "acme",
      indexName: "docs",
      publishableKey: "relevan_pub_test",
      fetch: fetchMock,
    });

    await client.search({ query: "rate limits" });

    expect(INTEGRATION_HEADER_VALUE).toBe(`@relevan/react/${VERSION}`);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-relevan-integration": INTEGRATION_HEADER_VALUE,
    });
  });
});
