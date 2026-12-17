// Proves the default wiring end to end, with no feedback code in the app: the
// client of the Vue components searches through the Nitro route, a click on a
// result reaches Relevan as a production click with its queryId, and one
// reportConversion call in a server route reaches Relevan with the queryId and
// the session.

import { createRelevanServerClient } from "@relevan-dev/client/server";
import { createRelevanRouteClient } from "@relevan-dev/vue";
import { createApp, defineEventHandler, toWebHandler } from "h3";
import { describe, expect, it } from "vitest";

import { defineRelevanHandler, reportConversion } from "./runtime/server/utils.js";
import { fakeRelevanApi, requestUrl, searchHit } from "./test-fixtures.js";
import { setRuntimeConfig } from "./test-stubs/imports.js";

const SITE = "https://shop.example.test";

/** A browser on the site: it sends and keeps the cookies of the server, as a browser does. */
export function browser(handle: (request: Request) => Promise<Response>) {
  const jar = new Map<string, string>();
  const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const fetchFromPage = async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("cookie", cookieHeader());
    headers.set("origin", SITE);
    headers.set("host", "shop.example.test");
    const response = await handle(
      new Request(new URL(requestUrl(input), SITE), { ...init, headers }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";");
      const separator = pair.indexOf("=");
      jar.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return response;
  };
  return { fetch: fetchFromPage, cookieHeader };
}

describe("feedback by default", () => {
  it("sends the click of a picked result and a one-line conversion from Nitro", async () => {
    setRuntimeConfig({ relevan: { index: "shop" } });
    const api = fakeRelevanApi([searchHit("sku-1", {}), searchHit("sku-2", {})], {
      queryId: "Root=1-6b23439d-38a64ddc109fa8bf5d8e49f0",
      sessionId: "s-42",
    });
    const client = createRelevanServerClient({
      apiBaseUrl: "https://api.example.test",
      orgSlug: "acme",
      apiKey: "relevan_read_secret",
      integration: "nuxt/test",
      fetch: api.fetch,
    });
    const app = createApp();
    // What the module adds: the route of `relevan.route`.
    app.use("/api/relevan", defineRelevanHandler({ client }));
    // What the app's checkout route does: one line.
    app.use(
      "/api/checkout",
      defineEventHandler(async (event) => ({
        reported: await reportConversion(
          event,
          { objectId: "sku-2", label: "purchase" },
          { client },
        ),
      })),
    );
    const page = browser(toWebHandler(app));
    const routeClient = createRelevanRouteClient({ fetch: page.fetch });

    // What <RelevanSearchBox>, <RelevanResults>, and useRelevanSearch do: search, then trackClick on a pick.
    const response = await routeClient.search({ query: "boots" });
    const position = 1;
    await routeClient.trackClick({
      queryId: response.searchContext.queryId,
      objectId: response.results[position]?.id ?? "",
      position,
    });
    const checkout = await page.fetch("/api/checkout", { method: "POST" });

    await expect(checkout.json()).resolves.toEqual({ reported: true });
    const feedback = api.calls.filter((call) =>
      call.url.endsWith("/v1-beta/acme/indexes/shop/feedback"),
    );
    expect(feedback.map((call) => call.body)).toEqual([
      {
        actionName: "click",
        queryId: "Root=1-6b23439d-38a64ddc109fa8bf5d8e49f0",
        objectId: "sku-2",
        position: 1,
        sessionId: "s-42",
      },
      {
        actionName: "conversion",
        label: "purchase",
        objectId: "sku-2",
        queryId: "Root=1-6b23439d-38a64ddc109fa8bf5d8e49f0",
        position: 1,
        sessionId: "s-42",
      },
    ]);
    for (const call of api.calls) {
      expect(call.headers["x-relevan-integration"]).toBe("nuxt/test");
      expect(call.headers["x-api-key"]).toBe("relevan_read_secret");
    }
  });
});
