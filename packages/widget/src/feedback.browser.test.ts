import { SESSION_STORAGE_KEY } from "@relevan-dev/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { conversionEvent, rememberPick, sendConversion } from "./feedback.js";
import { EVENTS_URL, jsonResponse, location, requestHeader, requestJson } from "./test-fixtures.js";
import { VERSION } from "./version.js";

const PICK = { queryId: "q-1", objectId: "doc-keys", position: 3 };

describe("conversions", () => {
  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem(SESSION_STORAGE_KEY, "session-1");
  });

  it("ties a conversion to the result that the reader last picked, once the route takes them", async () => {
    rememberPick(location, PICK);
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ accepted: 1 }));

    const sent = await sendConversion(
      { location, publishableKey: location.publishableKey, fetch: fetchMock, live: true },
      { label: "signup", value: 20, currency: "USD" },
    );

    expect(sent).toBe(true);
    const [url, request] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(EVENTS_URL);
    expect(requestHeader(request, "x-relevan-integration")).toBe(`widget/${VERSION}`);
    expect(request?.keepalive).toBe(true);
    expect(requestJson(request)).toMatchObject({
      events: [
        {
          action_name: "conversion",
          session_id: "session-1",
          query_id: "q-1",
          event_attributes: {
            object: { object_id: "doc-keys" },
            position: { ordinal: 3 },
            relevan: { label: "signup", value: 20, currency: "USD" },
          },
        },
      ],
    });
  });

  it("sends nothing while the events route does not take conversions", async () => {
    rememberPick(location, PICK);
    const fetchMock = vi.fn<typeof fetch>();

    const sent = await sendConversion(
      { location, publishableKey: location.publishableKey, fetch: fetchMock },
      { label: "signup" },
    );

    expect(sent).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("builds no event with no picked result, an old pick, another index, or a bad label", () => {
    const now = Date.now();
    expect(conversionEvent(location, { label: "signup" }, now)).toBeUndefined();

    rememberPick(location, PICK);
    expect(conversionEvent(location, { label: " " }, now)).toBeUndefined();
    expect(conversionEvent(location, { label: "x".repeat(201) }, now)).toBeUndefined();
    expect(conversionEvent(location, { label: "signup" }, now + 31 * 60 * 1000)).toBeUndefined();
    expect(
      conversionEvent({ ...location, indexName: "blog" }, { label: "signup" }, now),
    ).toBeUndefined();
  });

  it("sends a conversion on another object with no query attribution", () => {
    rememberPick(location, PICK);

    const event = conversionEvent(location, { label: "lead", objectId: "pricing" }, Date.now());

    expect(event).not.toHaveProperty("query_id");
    expect(event).toMatchObject({ event_attributes: { object: { object_id: "pricing" } } });
  });
});
