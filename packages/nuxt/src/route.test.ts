import { createRelevanServerClient } from "@relevan-dev/client/server";
import { createApp, toWebHandler } from "h3";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { defineRelevanHandler } from "./runtime/server/utils.js";
import { fakeRelevanApi, jsonResponse, searchHit } from "./test-fixtures.js";
import { setRuntimeConfig } from "./test-stubs/imports.js";
import { VERSION } from "./version.js";

const SITE = "https://shop.example.test";
const API = "https://api.example.test";
const HITS = [searchHit("sku-1", { title: "Boots" }), searchHit("sku-2", { title: "Socks" })];

/** The route as the module mounts it, on a web Request and Response. */
function handlerFor(options: Parameters<typeof defineRelevanHandler>[0]) {
  const app = createApp();
  app.use("/api/relevan", defineRelevanHandler(options));
  return toWebHandler(app);
}

function setup(options: Parameters<typeof defineRelevanHandler>[0] = {}) {
  const api = fakeRelevanApi(HITS);
  const client = createRelevanServerClient({
    apiBaseUrl: API,
    orgSlug: "acme",
    apiKey: "relevan_read_secret",
    integration: `nuxt/${VERSION}`,
    fetch: api.fetch,
  });
  return { api, handle: handlerFor({ index: "shop", client, ...options }) };
}

function post(action: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${SITE}/api/relevan/${action}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: SITE,
      host: "shop.example.test",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe(defineRelevanHandler, () => {
  beforeEach(() => {
    setRuntimeConfig({});
  });

  it("searches with the secret key and the nuxt integration label, and sets the session cookie", async () => {
    const { api, handle } = setup({ customerId: () => "user-7" });

    const response = await handle(
      post("search", { query: "boots", size: 5, mode: "autocomplete", partition: "x" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ searchContext: { queryId: "q-1" } });
    expect(api.calls[0]?.url).toBe(`${API}/v1/acme/indexes/shop/search`);
    // The page cannot set the partition or the customer: only the server can.
    expect(api.calls[0]?.body).toEqual({
      query: "boots",
      size: 5,
      mode: "autocomplete",
      customerId: "user-7",
    });
    expect(api.calls[0]?.headers).toMatchObject({
      "x-api-key": "relevan_read_secret",
      "x-relevan-integration": `nuxt/${VERSION}`,
    });
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toContain("relevan_sid=s-api");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("sends the session id of the cookie, and lets transformSearch add server-side fields", async () => {
    const { api, handle } = setup({
      transformSearch: (search, { index }) => ({ ...search, partition: `tenant-of-${index}` }),
    });

    await handle(
      post("search", { query: "boots", sessionId: "ignored" }, { cookie: "relevan_sid=s-old" }),
    );

    expect(api.calls[0]?.body).toEqual({
      query: "boots",
      sessionId: "s-old",
      partition: "tenant-of-shop",
    });
  });

  it("reports a click as production feedback from the server, and remembers it for a conversion", async () => {
    const { api, handle } = setup({ customerId: () => "user-7" });

    const response = await handle(
      post(
        "click",
        { queryId: "q-1", objectId: "sku-2", position: 1 },
        { cookie: "relevan_sid=s-1" },
      ),
    );

    expect(response.status).toBe(202);
    expect(api.calls[0]?.url).toBe(`${API}/v1-beta/acme/indexes/shop/feedback`);
    expect(api.calls[0]?.body).toEqual({
      actionName: "click",
      queryId: "q-1",
      objectId: "sku-2",
      position: 1,
      sessionId: "s-1",
      customerId: "user-7",
    });
    expect(api.calls[0]?.headers).toMatchObject({ "x-relevan-integration": `nuxt/${VERSION}` });
    const cookies = response.headers.getSetCookie();
    expect(cookies.some((cookie) => cookie.startsWith("relevan_attr="))).toBe(true);
  });

  it("ties a conversion to the last click on the object", async () => {
    const { api, handle } = setup();
    const clicked = await handle(
      post(
        "click",
        { queryId: "q-9", objectId: "sku-2", position: 4 },
        { cookie: "relevan_sid=s-1" },
      ),
    );
    const jar = clicked.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");

    const response = await handle(
      post("conversion", { objectId: "sku-2", label: "purchase" }, { cookie: jar }),
    );

    expect(response.status).toBe(202);
    expect(api.calls[1]?.body).toEqual({
      actionName: "conversion",
      label: "purchase",
      objectId: "sku-2",
      queryId: "q-9",
      position: 4,
      sessionId: "s-1",
    });
  });

  it("refuses a conversion with nothing to tie it to, and every conversion when they are off", async () => {
    const { api, handle } = setup();

    expect((await handle(post("conversion", { label: "signup" }))).status).toBe(400);
    const off = setup({ conversions: false });
    expect((await off.handle(post("conversion", { label: "signup", queryId: "q-1" }))).status).toBe(
      404,
    );
    expect(api.calls).toEqual([]);
    expect(off.api.calls).toEqual([]);
  });

  it("keeps no cookie when the reader declined it, and takes the session id of the body", async () => {
    const { api, handle } = setup();

    const response = await handle(
      post(
        "search",
        { query: "boots", sessionId: "s-tab" },
        { "x-relevan-session": "storage", cookie: "relevan_sid=s-old" },
      ),
    );

    expect(api.calls[0]?.body).toEqual({ query: "boots", sessionId: "s-tab" });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("searches only the allowed indexes", async () => {
    const { api, handle } = setup({ indexes: ["docs"] });

    expect((await handle(post("search", { query: "a", index: "secret" }))).status).toBe(400);
    expect((await handle(post("search", { query: "a", index: "docs" }))).status).toBe(200);
    expect(api.calls.map((call) => call.url)).toEqual([`${API}/v1/acme/indexes/docs/search`]);
  });

  it("refuses another site, a body that is not JSON, a bad body, and an unknown action", async () => {
    const { api, handle } = setup();

    expect(
      (await handle(post("search", { query: "a" }, { origin: "https://evil.example.test" })))
        .status,
    ).toBe(403);
    const text = new Request(`${SITE}/api/relevan/search`, { method: "POST", body: "query=a" });
    expect((await handle(text)).status).toBe(415);
    expect((await handle(post("search", { query: "" }))).status).toBe(400);
    expect((await handle(post("search", { query: "a", size: 1000 }))).status).toBe(400);
    expect((await handle(post("click", { queryId: "q-1", objectId: "sku-1" }))).status).toBe(400);
    expect((await handle(post("delete", {}))).status).toBe(404);
    expect(api.calls).toEqual([]);
  });

  it("passes a 4xx of the API to the page and turns a 5xx into 502", async () => {
    const answers = [
      jsonResponse({ message: "Unknown queryId" }, { status: 400 }),
      jsonResponse({}, { status: 503 }),
    ];
    const client = createRelevanServerClient({
      apiBaseUrl: API,
      orgSlug: "acme",
      apiKey: "relevan_read_secret",
      fetch: vi.fn<typeof fetch>(async () => answers.shift() ?? jsonResponse({})),
    });
    const handle = handlerFor({ index: "shop", client });

    const bad = await handle(post("click", { queryId: "q-x", objectId: "sku-1", position: 0 }));
    const down = await handle(post("search", { query: "a" }));

    expect(bad.status).toBe(400);
    await expect(bad.json()).resolves.toEqual({ message: "Unknown queryId" });
    expect(down.status).toBe(502);
  });
});
