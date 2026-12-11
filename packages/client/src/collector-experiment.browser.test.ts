import { describe, expect, it } from "vitest";

import { collectorInternals } from "./collector-internals.js";
import { collectorHarness } from "./collector-test-helpers.js";

describe("the experiment option of the collector", () => {
  const { sentEvents, start } = collectorHarness();

  it("tags every event with the experiment and arm", () => {
    const experiment = { name: "algolia-ab", arm: "algolia" };
    const collector = start({ experiment });

    collector.click({ objectId: "sku-1" });
    collector.view({ objectId: "sku-1", queryId: "q-1" });
    collectorInternals(collector)?.enqueue({
      action_name: "add_to_cart",
      timestamp: "2026-12-10T12:00:00.000Z",
      session_id: "session-1",
      event_attributes: { object: { object_id: "sku-1" }, relevan: { event_id: "event-1" } },
    });
    collector.flush();

    const events = sentEvents();
    expect(events.map((event) => event["action_name"])).toEqual(["click", "view", "add_to_cart"]);
    for (const event of events) {
      expect(event).toMatchObject({ event_attributes: { relevan: { experiment } } });
    }
    expect(events[0]).not.toHaveProperty("query_id");
  });

  it("sends no experiment without the option", () => {
    const collector = start();

    collector.click({ objectId: "sku-1" });
    collector.flush();

    expect(sentEvents()[0]).not.toHaveProperty("event_attributes.relevan.experiment");
  });
});
