import { describe, expect, it, vi } from "vitest";

import {
  EVENTS_URL,
  UUID,
  collectorHarness,
  eventIdOf,
  parseBatch,
} from "./collector-test-helpers.js";
import { createRelevanCollector } from "./collector.js";

describe(createRelevanCollector, () => {
  const { beacon, clearSends, eventsFetch, sends, sentEvents, start } = collectorHarness();

  it("sends a click as a UBI event with a keepalive fetch five seconds later", () => {
    const collector = start();

    collector.click({ objectId: "sku-1", queryId: "q-1", position: 3 });
    vi.advanceTimersByTime(4999);
    expect(sends()).toEqual([]);
    vi.advanceTimersByTime(1);

    expect(sends()).toMatchObject([{ via: "fetch", url: EVENTS_URL }]);
    expect(eventsFetch().mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      keepalive: true,
      credentials: "omit",
      headers: { "content-type": "application/json", "x-api-key": "relevan_pub_test" },
    });
    const { batch } = sends()[0] ?? {};
    expect(batch?.api_key).toBeUndefined();
    const [event] = batch?.events ?? [];
    const sessionId = event?.["session_id"];
    const eventId = eventIdOf(event);
    expect(sessionId).toMatch(UUID);
    expect(eventId).toMatch(UUID);
    expect(event).toEqual({
      action_name: "click",
      timestamp: "2026-12-10T12:00:00.000Z",
      session_id: sessionId,
      query_id: "q-1",
      event_attributes: {
        object: { object_id: "sku-1" },
        position: { ordinal: 3 },
        relevan: { event_id: eventId },
      },
    });
  });

  it("sends 20 events at once, without the wait", () => {
    const collector = start();

    for (let index = 0; index < 19; index += 1) {
      collector.view({ objectId: `sku-${String(index)}` });
    }
    expect(sends()).toEqual([]);
    collector.view({ objectId: "sku-19" });

    expect(sends()).toHaveLength(1);
    expect(sentEvents()).toHaveLength(20);
    vi.advanceTimersByTime(5000);
    expect(sends()).toHaveLength(1);
  });

  it("sends the queue with sendBeacon when the page hides, with the key in the body", () => {
    const collector = start();

    collector.view({ objectId: "sku-1" });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    expect(sends()).toMatchObject([
      { via: "beacon", url: EVENTS_URL, batch: { api_key: "relevan_pub_test" } }, // pragma: allowlist secret
    ]);
    expect(sentEvents().map((event) => event["action_name"])).toEqual(["view"]);
  });

  it("sends the queue when the tab turns hidden", () => {
    const collector = start();
    collector.view({ objectId: "sku-1" });

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));

    expect(sends()).toMatchObject([{ via: "beacon" }]);
  });

  it("keeps a batch that the route answers 429 for, and sends it again after the backoff", async () => {
    eventsFetch().mockResolvedValueOnce(Response.json({ error: "rate limited" }, { status: 429 }));
    const collector = start();

    collector.purchase({ orderId: "order-1", items: [{ objectId: "sku-1" }] });
    await vi.advanceTimersByTimeAsync(5000);
    await vi.advanceTimersByTimeAsync(30_000);
    collector.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    collector.flush();

    const [first, second, third] = sends().map((send) => send.batch.events.map(eventIdOf));
    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
    expect(third).toBeUndefined();
  });

  it("sends by a keepalive fetch with the key in a header when sendBeacon refuses as the page hides", async () => {
    beacon().mockReturnValue(false);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ accepted: 1, rejected: [] }, { status: 202 }),
    );
    const collector = start({ fetch: fetchMock });

    collector.view({ objectId: "sku-1" });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(EVENTS_URL);
    expect(init).toMatchObject({
      method: "POST",
      keepalive: true,
      credentials: "omit",
      headers: { "content-type": "application/json", "x-api-key": "relevan_pub_test" },
    });
    const batch = parseBatch(init?.body);
    expect(batch.api_key).toBeUndefined();
    expect(batch.events).toHaveLength(1);
  });

  describe("a failed send", () => {
    async function failOnePage(): Promise<unknown> {
      const fetchMock = vi.fn<typeof fetch>(async () => {
        throw new TypeError("Failed to fetch");
      });
      const page = start({ fetch: fetchMock });
      page.view({ objectId: "sku-1" });
      page.flush();
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });
      page.stop();
      const sent = parseBatch(fetchMock.mock.calls[0]?.[1]?.body).events[0];
      clearSends();
      return eventIdOf(sent);
    }

    it("is sent again by the next page once the backoff has passed, with the same event id", async () => {
      const eventId = await failOnePage();

      vi.advanceTimersByTime(10_000);
      start();
      expect(sends()).toEqual([]);

      vi.advanceTimersByTime(20_000);
      start();
      expect(sentEvents().map(eventIdOf)).toEqual([eventId]);
    });

    it("is dropped after 24 hours", async () => {
      await failOnePage();

      vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
      start().flush();

      expect(sends()).toEqual([]);
    });
  });

  describe("two tabs", () => {
    /**
     * Runs `otherTab` once, right after the next read of a queued event: the
     * other tab writes between the read and the write of this tab.
     */
    function interleave(otherTab: () => void) {
      const getItem = Storage.prototype.getItem;
      let pending = true;
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(function read(
        this: Storage,
        key: string,
      ) {
        const value = getItem.call(this, key);
        if (pending && key.startsWith("relevan:collector:queue:") && value !== null) {
          pending = false;
          otherTab();
        }
        return value;
      });
    }

    /** The object ids of the sent events, sorted. */
    function sentObjectIds(): string[] {
      return sentEvents()
        .map((event) => {
          const attributes = event["event_attributes"];
          const object =
            typeof attributes === "object" && attributes !== null && "object" in attributes
              ? attributes.object
              : undefined;
          return typeof object === "object" && object !== null && "object_id" in object
            ? String(object.object_id)
            : "";
        })
        .sort();
    }

    it("keeps the event that one tab queues while the other sends", () => {
      const firstTab = start();
      const secondTab = start();
      firstTab.view({ objectId: "sku-1" });

      interleave(() => {
        secondTab.view({ objectId: "sku-2" });
      });
      firstTab.flush();
      secondTab.flush();

      expect(sentObjectIds()).toEqual(["sku-1", "sku-2"]);
    });

    it("keeps the event that one tab queues while the other queues", () => {
      const firstTab = start();
      const secondTab = start();
      firstTab.view({ objectId: "sku-1" });

      interleave(() => {
        secondTab.view({ objectId: "sku-2" });
      });
      firstTab.view({ objectId: "sku-3" });
      firstTab.flush();

      expect(sentObjectIds()).toEqual(["sku-1", "sku-2", "sku-3"]);
    });
  });
});
