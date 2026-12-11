// Test helpers of the collector browser tests. Not part of the build.

import { type MockInstance, afterEach, beforeEach, vi } from "vitest";

import { type RelevanCollector, createRelevanCollector } from "./collector.js";

export const EVENTS_URL = "https://api.example.test/v1/public/acme/indexes/shop/events";

export const options = {
  apiBaseUrl: "https://api.example.test",
  orgSlug: "acme",
  indexName: "shop",
  publishableKey: "relevan_pub_test",
};

export const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

export interface SentBatch {
  api_key?: string;
  events: Record<string, unknown>[];
}

function isSentBatch(value: unknown): value is SentBatch {
  return (
    typeof value === "object" && value !== null && "events" in value && Array.isArray(value.events)
  );
}

export function parseBatch(body: unknown): SentBatch {
  const parsed: unknown = typeof body === "string" ? JSON.parse(body) : undefined;
  if (!isSentBatch(parsed)) {
    throw new Error(`not a batch: ${String(body)}`);
  }
  return parsed;
}

export function eventIdOf(event: Record<string, unknown> | undefined): unknown {
  const attributes = event?.["event_attributes"];
  if (typeof attributes !== "object" || attributes === null || !("relevan" in attributes)) {
    return undefined;
  }
  const { relevan } = attributes;
  return typeof relevan === "object" && relevan !== null && "event_id" in relevan
    ? relevan.event_id
    : undefined;
}

/** One send of the collector: its URL and parsed body, by `sendBeacon` or `fetch`. */
export interface Send {
  via: "beacon" | "fetch";
  url: string;
  batch: SentBatch;
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

/**
 * Installs a fresh page for each test: an empty `localStorage`, fake time from
 * 2026-12-10T12:00:00Z, a `sendBeacon` spy that accepts, and a global `fetch`
 * spy that answers 202 to the events route.
 */
export function collectorHarness() {
  let beacon: MockInstance<Navigator["sendBeacon"]> | undefined;
  let eventsFetch: MockInstance<typeof fetch> | undefined;
  let collectors: RelevanCollector[] = [];

  function spies() {
    if (beacon === undefined || eventsFetch === undefined) {
      throw new Error("the harness runs only inside a test");
    }
    return { beacon, eventsFetch };
  }

  beforeEach(() => {
    localStorage.clear();
    collectors = [];
    vi.useFakeTimers({
      now: new Date("2026-12-10T12:00:00.000Z"),
      toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    beacon = vi.spyOn(navigator, "sendBeacon").mockReturnValue(true);
    eventsFetch = vi
      .spyOn(globalThis, "fetch")
      // The queue reads only the status, so the sends of a test share one answer.
      .mockResolvedValue(Response.json({ accepted: 1, rejected: [] }, { status: 202 }));
  });

  afterEach(() => {
    for (const collector of collectors) {
      collector.stop();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /** Every send of the collectors, in order. */
  function sends(): Send[] {
    const { beacon: beaconSpy, eventsFetch: fetchSpy } = spies();
    const byBeacon = beaconSpy.mock.calls.map(([url, body], call) => ({
      order: beaconSpy.mock.invocationCallOrder[call] ?? 0,
      send: { via: "beacon" as const, url: String(url), batch: parseBatch(body) },
    }));
    const byFetch = fetchSpy.mock.calls.map(([input, init], call) => ({
      order: fetchSpy.mock.invocationCallOrder[call] ?? 0,
      send: { via: "fetch" as const, url: urlOf(input), batch: parseBatch(init?.body) },
    }));
    return [...byBeacon, ...byFetch]
      .sort((left, right) => left.order - right.order)
      .map(({ send }) => send);
  }

  return {
    beacon: () => spies().beacon,
    eventsFetch: () => spies().eventsFetch,
    /** Starts a collector, as a page load does. */
    start(extra: Partial<Parameters<typeof createRelevanCollector>[0]> = {}) {
      const collector = createRelevanCollector({ ...options, ...extra });
      collectors.push(collector);
      return collector;
    },
    sends,
    /** Forgets the sends so far. */
    clearSends() {
      spies().beacon.mockClear();
      spies().eventsFetch.mockClear();
    },
    /** The events of every send, in order. */
    sentEvents(): Record<string, unknown>[] {
      return sends().flatMap((send) => send.batch.events);
    },
  };
}
