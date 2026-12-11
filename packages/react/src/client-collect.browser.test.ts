import { afterEach, describe, expect, it, vi } from "vitest";

import { type RelevanClient, createRelevanClient } from "./client.js";
import {
  EVENTS_URL,
  UUID,
  collectorHarness,
  options,
  parseBatch,
} from "./collector-test-helpers.js";
import { jsonResponse, requestJson, searchHit, searchResponse } from "./test-fixtures.js";

describe("createRelevanClient with collect", () => {
  const { sends } = collectorHarness();
  let client: RelevanClient | undefined;

  afterEach(() => {
    client?.collector?.stop();
    client = undefined;
  });

  it("starts a collector that joins the searches of the client", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(searchResponse([searchHit("sku-a", {})], { queryId: "q-1" })),
    );
    client = createRelevanClient({ ...options, fetch: fetchMock, collect: true });

    await client.search({ query: "boots" });
    client.collector?.view({ objectId: "sku-a" });
    client.collector?.flush();

    // The collector sends through the fetch of the client, not the global one.
    expect(sends()).toEqual([]);
    const eventsCall = fetchMock.mock.calls.find(([url]) => url === EVENTS_URL);
    expect(eventsCall).toBeDefined();
    const [event] = parseBatch(eventsCall?.[1]?.body).events;
    expect(event?.["session_id"]).toMatch(UUID);
    expect(requestJson(fetchMock.mock.calls[0]?.[1])).toMatchObject({
      sessionId: event?.["session_id"],
    });
    expect(event).toMatchObject({
      action_name: "view",
      query_id: "q-1",
      event_attributes: { position: { ordinal: 0 } },
    });
  });

  it("starts no collector by default", () => {
    client = createRelevanClient(options);

    expect(client.collector).toBeUndefined();
  });
});
