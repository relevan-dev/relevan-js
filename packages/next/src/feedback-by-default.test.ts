// Proves the default wiring end to end, with no feedback code in the app: the
// client that the components use searches through the route handler, a click
// on a result reaches Relevan as a production click with its queryId, and one
// reportConversion call reaches Relevan with the queryId and the session.

import { createRelevanServerClient } from "@relevan-dev/client/server";
import { describe, expect, it } from "vitest";

import { createRelevanRouteClient } from "./route-client.js";
import { reportConversion } from "./server-conversion.js";
import { relevanRoute } from "./server-route.js";
import { fakeRelevanApi, requestUrl, searchHit } from "./test-fixtures.js";

const SITE = "https://shop.example.test";

/** A browser on the site: it sends and keeps the cookies of the route, as a browser does. */
function browser(handle: (request: Request) => Promise<Response>) {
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
  it("sends the click of a picked result and a one-line conversion from the server", async () => {
    const api = fakeRelevanApi([searchHit("sku-1", {}), searchHit("sku-2", {})], {
      queryId: "q-42",
      sessionId: "s-42",
    });
    const client = createRelevanServerClient({
      apiBaseUrl: "https://api.example.test",
      orgSlug: "acme",
      apiKey: "relevan_read_secret",
      integration: "next/test",
      fetch: api.fetch,
    });
    const page = browser(relevanRoute({ index: "shop", client }).POST);
    const routeClient = createRelevanRouteClient({ fetch: page.fetch });

    // What <SearchBox>, <SearchResults>, and useRelevanSearch do: search, then trackClick on a pick.
    const response = await routeClient.search({ query: "boots" });
    const position = 1;
    const hit = response.results[position];
    await routeClient.trackClick({
      queryId: response.searchContext.queryId,
      objectId: hit?.id ?? "",
      position,
    });
    // What the checkout server action does: one line.
    const reported = await reportConversion(
      { objectId: "sku-2", label: "purchase" },
      { client, cookieHeader: page.cookieHeader() },
    );

    expect(reported).toBe(true);
    const feedback = api.calls.filter((call) =>
      call.url.endsWith("/v1-beta/acme/indexes/shop/feedback"),
    );
    expect(feedback.map((call) => call.body)).toEqual([
      { actionName: "click", queryId: "q-42", objectId: "sku-2", position: 1, sessionId: "s-42" },
      {
        actionName: "conversion",
        label: "purchase",
        objectId: "sku-2",
        queryId: "q-42",
        position: 1,
        sessionId: "s-42",
      },
    ]);
    for (const call of api.calls) {
      expect(call.headers["x-relevan-integration"]).toBe("next/test");
      expect(call.headers["x-api-key"]).toBe("relevan_read_secret");
    }
  });
});
