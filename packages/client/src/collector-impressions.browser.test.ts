import { afterEach, describe, expect, it } from "vitest";

import type { RelevanCollector } from "./collector.js";

import { collectorHarness } from "./collector-test-helpers.js";

/** Adds a result card of 100 px to the page, after an optional spacer. */
function resultCard(spacerHeight = 0): HTMLElement {
  if (spacerHeight > 0) {
    const spacer = document.createElement("div");
    spacer.style.height = `${String(spacerHeight)}px`;
    document.body.append(spacer);
  }
  const card = document.createElement("div");
  card.style.height = "100px";
  document.body.append(card);
  return card;
}

describe("observeImpressions", () => {
  const { sentEvents, start } = collectorHarness();

  afterEach(() => {
    document.body.replaceChildren();
  });

  function impressionsOf(objectId: string) {
    return sentEvents().filter(
      (event) =>
        event["action_name"] === "impression" &&
        JSON.stringify(event["event_attributes"]).includes(`"object_id":"${objectId}"`),
    );
  }

  /**
   * Sends the waiting events until the impression of a visible control result
   * arrives. The observer reports every watched element in the same pass, so
   * the other results have had their chance by then.
   */
  async function waitForControl(collector: RelevanCollector) {
    const control = document.createElement("div");
    control.style.height = "100px";
    document.body.prepend(control);
    collector.observeImpressions(control, { objectId: "control", queryId: "q-1" });
    await expect
      .poll(() => {
        collector.flush();
        return impressionsOf("control").length;
      })
      .toBeGreaterThan(0);
  }

  it("sends one impression for a result seen twice in one search", async () => {
    const collector = start();
    collector.observeImpressions(resultCard(), { objectId: "sku-1", queryId: "q-1", position: 0 });
    await expect
      .poll(() => {
        collector.flush();
        return impressionsOf("sku-1").length;
      })
      .toBe(1);

    // A re-render shows the same result in a new element.
    collector.observeImpressions(resultCard(), { objectId: "sku-1", queryId: "q-1", position: 0 });
    await waitForControl(collector);

    expect(impressionsOf("sku-1")).toMatchObject([
      {
        action_name: "impression",
        query_id: "q-1",
        event_attributes: { object: { object_id: "sku-1" }, position: { ordinal: 0 } },
      },
    ]);
  });

  it("sends no impression for a result below the fold until it scrolls into view", async () => {
    const collector = start();
    const card = resultCard(window.innerHeight * 2);

    collector.observeImpressions(card, { objectId: "sku-9", queryId: "q-1", position: 8 });
    await waitForControl(collector);
    expect(impressionsOf("sku-9")).toEqual([]);

    card.scrollIntoView();
    await expect
      .poll(() => {
        collector.flush();
        return impressionsOf("sku-9").length;
      })
      .toBe(1);
  });

  it("sends nothing for an element after its cleanup runs", async () => {
    const collector = start();
    const card = resultCard();

    const unobserve = collector.observeImpressions(card, { objectId: "sku-9", queryId: "q-1" });
    unobserve();
    await waitForControl(collector);

    expect(impressionsOf("sku-9")).toEqual([]);
  });

  it("sends a new impression for the same result in a new search", async () => {
    const collector = start();

    collector.observeImpressions(resultCard(), { objectId: "sku-1", queryId: "q-1" });
    collector.observeImpressions(resultCard(), { objectId: "sku-1", queryId: "q-2" });
    await waitForControl(collector);

    expect(impressionsOf("sku-1").map((event) => event["query_id"])).toEqual(["q-1", "q-2"]);
  });
});
