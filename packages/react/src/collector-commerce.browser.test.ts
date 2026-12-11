import { describe, expect, it } from "vitest";

import { collectorHarness, eventIdOf } from "./collector-test-helpers.js";
import { createRelevanCollector } from "./collector.js";

describe(createRelevanCollector, () => {
  const { sentEvents, start } = collectorHarness();

  it("sends an add-to-cart with its quantity and price", () => {
    const collector = start();

    collector.addToCart({
      objectId: "sku-1",
      queryId: "q-1",
      position: 2,
      quantity: 2,
      value: 59.9,
      currency: "EUR",
    });
    collector.flush();

    const [event] = sentEvents();
    expect(event).toEqual({
      action_name: "add_to_cart",
      timestamp: "2026-12-10T12:00:00.000Z",
      session_id: event?.["session_id"],
      query_id: "q-1",
      event_attributes: {
        object: { object_id: "sku-1" },
        position: { ordinal: 2 },
        relevan: { event_id: eventIdOf(event), quantity: 2, value: 59.9, currency: "EUR" },
      },
    });
  });

  it("sends a purchase as one event per line, each with the order id", () => {
    const collector = start();
    collector.click({ objectId: "sku-2", queryId: "q-7", position: 0 });

    collector.purchase({
      orderId: "order-1",
      currency: "EUR",
      items: [
        { objectId: "sku-1", quantity: 1, value: 10 },
        { objectId: "sku-2", quantity: 3, value: 30, currency: "USD" },
        { objectId: "sku-3" },
      ],
    });
    collector.flush();

    const purchases = sentEvents().filter((event) => event["action_name"] === "purchase");
    expect(
      purchases.map((event) => ({
        query_id: event["query_id"],
        event_attributes: event["event_attributes"],
      })),
    ).toEqual([
      {
        query_id: undefined,
        event_attributes: {
          object: { object_id: "sku-1" },
          relevan: {
            event_id: eventIdOf(purchases[0]),
            order_id: "order-1",
            quantity: 1,
            value: 10,
            currency: "EUR",
          },
        },
      },
      {
        query_id: "q-7",
        event_attributes: {
          object: { object_id: "sku-2" },
          position: { ordinal: 0 },
          relevan: {
            event_id: eventIdOf(purchases[1]),
            order_id: "order-1",
            quantity: 3,
            value: 30,
            currency: "USD",
          },
        },
      },
      {
        query_id: undefined,
        event_attributes: {
          object: { object_id: "sku-3" },
          relevan: { event_id: eventIdOf(purchases[2]), order_id: "order-1" },
        },
      },
    ]);
    expect(new Set(purchases.map(eventIdOf)).size).toBe(3);
  });

  it("drops the price of a line with no currency, so the route still takes the line", () => {
    const collector = start();

    collector.purchase({ orderId: "order-1", items: [{ objectId: "sku-1", value: 10 }] });
    collector.flush();

    expect(sentEvents()[0]?.["event_attributes"]).toEqual({
      object: { object_id: "sku-1" },
      relevan: { event_id: eventIdOf(sentEvents()[0]), order_id: "order-1" },
    });
  });
});
