import { type Mock, describe, expect, it, vi } from "vitest";

import { RelevanError } from "./client.js";
import { SERVER_INTEGRATION_HEADER_VALUE, createRelevanServerClient } from "./server-client.js";
import { FEEDBACK_API_VERSION } from "./server-urls.js";
import {
  jsonResponse,
  requestJson,
  requestUrl,
  searchHit,
  searchResponse,
} from "./test-fixtures.js";
import { VERSION } from "./version.js";

const options = {
  apiBaseUrl: "https://api.example.test/",
  orgSlug: "acme",
  apiKey: "relevan_read_secret",
};

function call(fetchMock: Mock<typeof fetch>, index: number) {
  const [url, init] = fetchMock.mock.calls[index] ?? [];
  return { url: url === undefined ? undefined : requestUrl(url), init, body: requestJson(init) };
}

describe(createRelevanServerClient, () => {
  it("searches the private route with the secret key and the integration header", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("doc-1", {})], { queryId: "q-1" })),
    );
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    const response = await client.search("docs", {
      query: "rate limits",
      mode: "autocomplete",
      sessionId: "s-1",
      customerId: "user-1",
    });

    expect(response.searchContext.queryId).toBe("q-1");
    const { url, init, body } = call(fetchMock, 0);
    expect(url).toBe("https://api.example.test/v1/acme/indexes/docs/search");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": "relevan_read_secret",
        "x-relevan-integration": `js-server/${VERSION}`,
      },
    });
    expect(body).toEqual({
      query: "rate limits",
      mode: "autocomplete",
      sessionId: "s-1",
      customerId: "user-1",
    });
  });

  it("sends feedback to the feedback route of FEEDBACK_API_VERSION", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ message: "ok" }, { status: 202 }),
    );
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    await client.feedback("docs", {
      actionName: "search_judgment",
      queryId: "q-1",
      grade: 2,
      description: undefined,
    });

    const { url, body } = call(fetchMock, 0);
    expect(FEEDBACK_API_VERSION).toBe("v1-beta");
    expect(url).toBe("https://api.example.test/v1-beta/acme/indexes/docs/feedback");
    expect(body).toEqual({ actionName: "search_judgment", queryId: "q-1", grade: 2 });
  });

  it("sends a click and a conversion as feedback actions", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ message: "ok" }, { status: 202 }),
    );
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    await client.click("docs", {
      queryId: "q-1",
      objectId: "doc-1",
      position: 3,
      sessionId: "s-1",
    });
    await client.conversion("docs", { label: "signup", objectId: "doc-1", customerId: "user-1" });

    expect(call(fetchMock, 0).body).toEqual({
      actionName: "click",
      queryId: "q-1",
      objectId: "doc-1",
      position: 3,
      sessionId: "s-1",
    });
    expect(call(fetchMock, 1).body).toEqual({
      actionName: "conversion",
      label: "signup",
      objectId: "doc-1",
      customerId: "user-1",
    });
  });

  it("posts behavior events as a batch and returns the result", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ accepted: 1, rejected: [] }, { status: 202 }),
    );
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });
    const event = {
      action_name: "purchase" as const,
      timestamp: "2026-12-16T12:00:00.000Z",
      session_id: "s-1",
      query_id: "q-1",
      customerId: "user-1",
      event_attributes: {
        object: { object_id: "sku-1" },
        relevan: { order_id: "order-1", quantity: 1, value: 59.9, currency: "EUR" },
      },
    };

    const result = await client.events("shop", [event]);

    expect(result).toEqual({ accepted: 1, rejected: [] });
    expect(call(fetchMock, 0).url).toBe("https://api.example.test/v1/acme/indexes/shop/events");
    expect(call(fetchMock, 0).body).toEqual({ events: [event] });
  });

  it("lists filter values", async () => {
    const values = { count: 2, fields: {}, ranges: {} };
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(values));
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    await expect(client.filterValues("shop", { fields: ["brand"] })).resolves.toEqual(values);
    await client.filterValues("shop");

    expect(call(fetchMock, 0).url).toBe(
      "https://api.example.test/v1/acme/indexes/shop/filter-values",
    );
    expect(call(fetchMock, 0).body).toEqual({ fields: ["brand"] });
    expect(call(fetchMock, 1).body).toEqual({});
  });

  it("rejects with a RelevanError that carries the status, the message, and Retry-After", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        { message: "Too many requests" },
        { status: 429, headers: { "retry-after": "7", "content-type": "application/json" } },
      ),
    );
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    const error = await client
      .feedback("docs", { actionName: "click" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RelevanError);
    expect(error).toMatchObject({
      status: 429,
      message: "Too many requests",
      retryAfterSeconds: 7,
    });
  });

  it("rejects a search response without a queryId", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ results: [] }));
    const client = createRelevanServerClient({ ...options, fetch: fetchMock });

    await expect(client.search("docs", { query: "x" })).rejects.toThrow("unknown response");
  });

  it("sends the integration that a library on top of the client gives", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({ message: "ok" }, { status: 202 }),
    );
    const client = createRelevanServerClient({
      ...options,
      fetch: fetchMock,
      integration: "next/1.0.0",
    });

    await client.click("docs", { queryId: "q-1", objectId: "doc-1", position: 0 });

    expect(client.integration).toBe("next/1.0.0");
    expect(call(fetchMock, 0).init?.headers).toMatchObject({
      "x-relevan-integration": "next/1.0.0",
    });
  });

  it("defaults to the production API and its own integration value", () => {
    const client = createRelevanServerClient({ orgSlug: "acme", apiKey: "relevan_read_x" });

    expect(client.apiBaseUrl).toBe("https://api.relevan.dev");
    expect(client.integration).toBe(SERVER_INTEGRATION_HEADER_VALUE);
  });

  it("refuses a publishable key and a missing key or org", () => {
    expect(() => createRelevanServerClient({ orgSlug: "acme", apiKey: "relevan_pub_x" })).toThrow(
      "publishable key",
    );
    expect(() => createRelevanServerClient({ orgSlug: "acme", apiKey: "" })).toThrow("apiKey");
    expect(() => createRelevanServerClient({ orgSlug: "", apiKey: "relevan_read_x" })).toThrow(
      "orgSlug",
    );
  });
});
