// search() and reportConversion() read and set cookies through next/headers
// in the App Router. This file replaces next/headers with a cookie store.

import { createRelevanServerClient } from "@relevan-dev/client/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reportConversion } from "./server-conversion.js";
import { search } from "./server-search.js";
import { fakeRelevanApi, jsonResponse, searchHit } from "./test-fixtures.js";

const store = vi.hoisted(() => ({
  values: new Map<string, string>(),
  set: vi.fn<(name: string, value: string) => void>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = store.values.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: store.set,
  }),
}));

function client(fetchMock: typeof fetch) {
  return createRelevanServerClient({
    apiBaseUrl: "https://api.example.test",
    orgSlug: "acme",
    apiKey: "relevan_read_secret",
    fetch: fetchMock,
  });
}

describe("server helpers in the App Router", () => {
  beforeEach(() => {
    store.values.clear();
    store.set.mockReset();
    vi.stubEnv("RELEVAN_INDEX", "shop");
    vi.spyOn(console, "warn").mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("search() continues the session of the cookie", async () => {
    store.values.set("relevan_sid", "s-cookie");
    const api = fakeRelevanApi([searchHit("sku-1", {})], { queryId: "q-1", sessionId: "s-cookie" });

    const response = await search({ query: "boots" }, { client: client(api.fetch) });

    expect(response.searchContext.queryId).toBe("q-1");
    expect(api.calls[0]?.url).toBe("https://api.example.test/v1/acme/indexes/shop/search");
    expect(api.calls[0]?.body).toEqual({ query: "boots", sessionId: "s-cookie" });
    expect(store.set).not.toHaveBeenCalled();
  });

  it("search() sets the session cookie of a new session where Next.js allows it", async () => {
    const api = fakeRelevanApi([], { queryId: "q-1", sessionId: "s-new" });

    await search({ index: "docs", query: "boots" }, { client: client(api.fetch) });

    expect(api.calls[0]?.url).toBe("https://api.example.test/v1/acme/indexes/docs/search");
    expect(store.set).toHaveBeenCalledWith(
      "relevan_sid",
      "s-new",
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it("reportConversion() takes the session and the last click on the object from the cookies", async () => {
    const at = Math.floor(Date.now() / 1000);
    store.values.set("relevan_sid", "s-1");
    store.values.set(
      "relevan_attr",
      JSON.stringify([{ index: "shop", objectId: "sku-2", queryId: "q-7", position: 2, at }]),
    );
    const api = fakeRelevanApi([]);

    await expect(
      reportConversion({ objectId: "sku-2", label: "purchase" }, { client: client(api.fetch) }),
    ).resolves.toBe(true);

    expect(api.calls[0]?.url).toBe("https://api.example.test/v1-beta/acme/indexes/shop/feedback");
    expect(api.calls[0]?.body).toEqual({
      actionName: "conversion",
      label: "purchase",
      objectId: "sku-2",
      queryId: "q-7",
      position: 2,
      sessionId: "s-1",
    });
  });

  it("reportConversion() with no object claims no click, and sends the session", async () => {
    store.values.set("relevan_sid", "s-1");
    store.values.set(
      "relevan_attr",
      JSON.stringify([
        {
          index: "shop",
          objectId: "sku-2",
          queryId: "q-7",
          position: 2,
          at: Math.floor(Date.now() / 1000),
        },
      ]),
    );
    const api = fakeRelevanApi([]);

    await reportConversion(
      { label: "signup", customerId: "user-1" },
      { client: client(api.fetch) },
    );

    expect(api.calls[0]?.body).toEqual({
      actionName: "conversion",
      label: "signup",
      sessionId: "s-1",
      customerId: "user-1",
    });
  });

  it("reportConversion() never throws: it resolves to false when Relevan refuses or nothing ties it", async () => {
    const failing = client(
      vi.fn<typeof fetch>(async () => jsonResponse({ message: "down" }, { status: 503 })),
    );

    await expect(
      reportConversion({ label: "signup", queryId: "q-1" }, { client: failing }),
    ).resolves.toBe(false);
    await expect(reportConversion({ label: "signup" }, { client: failing })).resolves.toBe(false);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });
});
