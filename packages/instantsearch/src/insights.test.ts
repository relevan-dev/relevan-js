import { describe, expect, it, vi } from "vitest";

import type { ClickFeedback, ConversionFeedback, FeedbackSink } from "./feedback.js";

import { createInsightsClient } from "./insights.js";

function recordingSink() {
  const clicks: [string, ClickFeedback][] = [];
  const conversions: [string, ConversionFeedback][] = [];
  const sink: FeedbackSink = {
    click: (index, event) => clicks.push([index, event]),
    conversion: (index, event) => conversions.push([index, event]),
  };
  return { sink, clicks, conversions };
}

describe(createInsightsClient, () => {
  it("acts as a search-insights client that needs no init call", () => {
    expect(createInsightsClient(recordingSink().sink).version).toBe("2.17.2");
  });

  it("turns each clicked object into a click with a 0-based position", () => {
    const { sink, clicks } = recordingSink();
    createInsightsClient(sink)("clickedObjectIDsAfterSearch", {
      index: "products",
      queryID: "q-1",
      objectIDs: ["sku-1", "sku-2"],
      positions: [3, 4],
      eventName: "Hit Clicked",
    });

    expect(clicks).toEqual([
      ["products", { queryId: "q-1", objectId: "sku-1", position: 2 }],
      ["products", { queryId: "q-1", objectId: "sku-2", position: 3 }],
    ]);
  });

  it("turns purchases and add-to-carts into conversions with their line values", () => {
    const { sink, conversions } = recordingSink();
    const insights = createInsightsClient(sink);
    insights("purchasedObjectIDsAfterSearch", {
      index: "products",
      objectIDs: ["sku-1"],
      objectData: [{ queryID: "q-1", price: 20, quantity: 2 }],
      currency: "EUR",
      eventName: "Order Placed",
    });
    insights("convertedObjectIDsAfterSearch", {
      index: "products",
      queryID: "q-2",
      objectIDs: ["sku-2"],
      eventName: "Added",
      eventSubtype: "addToCart",
    });

    expect(conversions).toEqual([
      [
        "products",
        {
          kind: "purchase",
          objectId: "sku-1",
          queryId: "q-1",
          label: "Order Placed",
          value: 40,
          currency: "EUR",
          quantity: 2,
        },
      ],
      ["products", { kind: "add_to_cart", objectId: "sku-2", queryId: "q-2", label: "Added" }],
    ]);
  });

  it("answers the user token methods and leaves out views and usage events", () => {
    const { sink, clicks, conversions } = recordingSink();
    const insights = createInsightsClient(sink);
    const listener = vi.fn();
    const callback = vi.fn();
    insights("onUserTokenChange", listener, { immediate: true });
    insights("setUserToken", "anonymous-1");
    insights("getUserToken", null, callback);
    insights("viewedObjectIDs", { index: "products", objectIDs: ["sku-1"] });
    insights("sendEvents", [{ eventType: "instantsearch" }]);

    expect(listener).toHaveBeenLastCalledWith("anonymous-1");
    expect(callback).toHaveBeenCalledWith(null, "anonymous-1");
    expect([...clicks, ...conversions]).toEqual([]);
  });
});
