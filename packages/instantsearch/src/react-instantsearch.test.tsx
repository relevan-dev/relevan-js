// React InstantSearch with its `<Hits>` widget, in Chromium. A click on a hit
// and `reportConversion` send feedback through the server handler.

import { Configure, Hits, InstantSearch } from "react-instantsearch";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { createRelevanInstantSearch } from "./instantsearch.js";
import { settle } from "./test-fixtures.js";
import { fakeHandler, feedbackEvents } from "./test-handler.js";

function ProductHit({ hit }: { hit: Record<string, unknown> }) {
  return <span>{String(hit["title"])}</span>;
}

describe("React InstantSearch in server mode", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("sends a click on a hit, and a conversion of it with one call", async () => {
    const fetchMock = fakeHandler();
    const { searchClient, insights, reportConversion } = createRelevanInstantSearch({
      endpoint: "/api/relevan",
      fetch: fetchMock,
    });
    const screen = await render(
      <InstantSearch indexName="products" searchClient={searchClient} insights={insights}>
        <Configure query="shoe" />
        <Hits hitComponent={ProductHit} />
      </InstantSearch>,
    );
    await screen.getByText("Blue trail shoe").click();
    reportConversion({ objectId: "sku-2", label: "purchase" });
    await settle();

    expect(feedbackEvents(fetchMock)).toEqual([
      { actionName: "click", queryId: "q-1", objectId: "sku-2", position: 1 },
      {
        actionName: "conversion",
        objectId: "sku-2",
        queryId: "q-1",
        position: 1,
        label: "purchase",
      },
    ]);
  });
});
