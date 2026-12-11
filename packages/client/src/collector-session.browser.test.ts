import { describe, expect, it, vi } from "vitest";

import { createRelevanClient } from "./client.js";
import { UUID, collectorHarness, options } from "./collector-test-helpers.js";
import { type RelevanCollector, createRelevanCollector } from "./collector.js";
import { jsonResponse, requestJson, searchHit, searchResponse } from "./test-fixtures.js";

describe(createRelevanCollector, () => {
  const { clearSends, sentEvents, start } = collectorHarness();

  describe("the session", () => {
    function searchingClient(collector: RelevanCollector) {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        jsonResponse(
          searchResponse([searchHit("sku-a", {}), searchHit("sku-b", {})], {
            queryId: "q-1",
            sessionId: "server-session",
          }),
        ),
      );
      const client = createRelevanClient({ ...options, fetch: fetchMock, collector });
      return { client, fetchMock };
    }

    function searchedSessionId(
      fetchMock: ReturnType<typeof searchingClient>["fetchMock"],
      call = 0,
    ) {
      const body = requestJson(fetchMock.mock.calls[call]?.[1]);
      return typeof body === "object" && body !== null && "sessionId" in body
        ? body.sessionId
        : undefined;
    }

    it("starts at the first page load, and the first search sends it", async () => {
      const collector = start();
      const { client, fetchMock } = searchingClient(collector);

      await client.search({ query: "boots" });
      await client.search({ query: "red boots" });
      collector.view({ objectId: "sku-a" });
      collector.flush();

      const sessionId = sentEvents()[0]?.["session_id"];
      expect(sessionId).toMatch(UUID);
      expect(searchedSessionId(fetchMock, 0)).toBe(sessionId);
      expect(searchedSessionId(fetchMock, 1)).toBe(sessionId);
    });

    it("is shared by every tab of the site", async () => {
      const firstTab = start();
      const { client, fetchMock } = searchingClient(firstTab);
      const secondTab = start();

      await client.search({ query: "boots" });
      secondTab.view({ objectId: "sku-a" });
      secondTab.flush();

      expect(sentEvents()[0]?.["session_id"]).toBe(searchedSessionId(fetchMock));
    });

    it("ends after 30 minutes with no event", async () => {
      const collector = start();
      collector.view({ objectId: "sku-1" });
      await vi.advanceTimersByTimeAsync(29 * 60 * 1000);
      collector.view({ objectId: "sku-2" });
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 1);
      collector.view({ objectId: "sku-3" });
      collector.flush();

      const [first, second, third] = sentEvents().map((event) => event["session_id"]);
      expect(second).toBe(first);
      expect(third).toMatch(UUID);
      expect(third).not.toBe(first);
    });

    it("ties a product page in a new tab to the search that showed the product", async () => {
      const searchPage = start();
      const { client } = searchingClient(searchPage);
      await client.search({ query: "boots" });
      searchPage.stop();

      const productPage = start();
      productPage.view({ objectId: "sku-b" });
      productPage.flush();

      expect(sentEvents()[0]).toMatchObject({
        query_id: "q-1",
        event_attributes: { object: { object_id: "sku-b" }, position: { ordinal: 1 } },
      });
    });

    it("ties an object to the search of its own index when two indexes return it", async () => {
      const shopPage = start();
      const { client: shopClient } = searchingClient(shopPage);
      const outletPage = start({ indexName: "outlet" });
      const outletClient = createRelevanClient({
        ...options,
        indexName: "outlet",
        collector: outletPage,
        fetch: vi.fn<typeof fetch>(async () =>
          jsonResponse(searchResponse([searchHit("sku-b", {})], { queryId: "q-outlet" })),
        ),
      });

      await shopClient.search({ query: "boots" });
      await outletClient.search({ query: "boots" });
      shopPage.view({ objectId: "sku-b" });
      shopPage.flush();

      expect(sentEvents()[0]).toMatchObject({
        query_id: "q-1",
        event_attributes: { position: { ordinal: 1 } },
      });
    });

    it("does not tie a product to a search more than 30 minutes old", async () => {
      const searchPage = start();
      const { client } = searchingClient(searchPage);
      await client.search({ query: "boots" });
      searchPage.view({ objectId: "sku-a" });
      await vi.advanceTimersByTimeAsync(20 * 60 * 1000);
      searchPage.view({ objectId: "sku-a" });
      await vi.advanceTimersByTimeAsync(11 * 60 * 1000);
      clearSends();

      searchPage.view({ objectId: "sku-b" });
      searchPage.flush();

      expect(sentEvents()).toHaveLength(1);
      expect(sentEvents()[0]).not.toHaveProperty("query_id");
      expect(sentEvents()[0]).not.toHaveProperty("event_attributes.position");
    });

    it("sets no cookie", async () => {
      const collector = start();
      const { client } = searchingClient(collector);
      await client.search({ query: "boots" });
      collector.click({ objectId: "sku-a", queryId: "q-1", position: 0 });
      collector.flush();

      expect(document.cookie).toBe("");
    });

    it("still sends events when the storage throws", () => {
      vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
      const collector = start();

      collector.view({ objectId: "sku-1" });
      collector.view({ objectId: "sku-2" });
      collector.flush();

      const [first, second] = sentEvents().map((event) => event["session_id"]);
      expect(first).toMatch(UUID);
      expect(second).toBe(first);
    });
  });
});
