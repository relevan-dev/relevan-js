import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_STORAGE_KEY, createRelevanClient } from "./client.js";
import { UUID, collectorHarness, options } from "./collector-test-helpers.js";
import { type RelevanCollector, createRelevanCollector } from "./collector.js";
import { jsonResponse, requestJson, searchHit, searchResponse } from "./test-fixtures.js";

/** Every `localStorage` value, to check what the collector keeps. */
function storedValues(): string {
  return Object.keys(localStorage)
    .map((key) => `${key}=${localStorage.getItem(key) ?? ""}`)
    .join("\n");
}

/**
 * Searches twice through a client joined to `collector`, then records events
 * with and without a `queryId`. Returns the `sessionId` of each search request.
 */
async function browse(collector: RelevanCollector): Promise<unknown[]> {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  const fetchMock = vi.fn<typeof fetch>(async () =>
    jsonResponse(
      searchResponse([searchHit("sku-a", {})], { queryId: "q-1", sessionId: "server-session" }),
    ),
  );
  const client = createRelevanClient({ ...options, fetch: fetchMock, collector });
  await client.search({ query: "boots" });
  await client.search({ query: "red boots" });
  collector.view({ objectId: "sku-a" });
  collector.click({ objectId: "sku-b", queryId: "q-1", position: 0 });
  collector.addToCart({ objectId: "sku-b" });
  collector.flush();
  return fetchMock.mock.calls.map(([, init]) => {
    const body = requestJson(init);
    return typeof body === "object" && body !== null && "sessionId" in body
      ? body.sessionId
      : undefined;
  });
}

/** The keys of the session and the attribution maps that the collector keeps. */
function sessionKeys(): string[] {
  return Object.keys(localStorage).filter(
    (key) => key.endsWith(":session") || key.includes(":attribution:"),
  );
}

describe(createRelevanCollector, () => {
  const { sends, sentEvents, start } = collectorHarness();

  describe("without a consent decision", () => {
    it("sends events with the session id and keeps no client_id", () => {
      const collector = start();

      collector.view({ objectId: "sku-1" });
      collector.flush();

      const [event] = sentEvents();
      expect(event?.["session_id"]).toMatch(UUID);
      expect(event).not.toHaveProperty("client_id");
      expect(collector.getIds()).toEqual({ session_id: event?.["session_id"] });
    });
  });

  describe("setConsent(true)", () => {
    it("creates a client_id that every event and getIds() carry", () => {
      const collector = start();

      collector.setConsent(true);
      collector.view({ objectId: "sku-1" });
      collector.flush();

      const [event] = sentEvents();
      expect(event?.["client_id"]).toMatch(UUID);
      expect(collector.getIds()).toEqual({
        client_id: event?.["client_id"],
        session_id: event?.["session_id"],
      });
    });

    it("keeps the client_id across sessions", () => {
      start().setConsent(true);
      const { client_id: first } = start().getIds();

      vi.advanceTimersByTime(7 * 24 * 60 * 60 * 1000);
      const nextSession = start();
      nextSession.view({ objectId: "sku-1" });
      nextSession.flush();

      expect(first).toMatch(UUID);
      expect(sentEvents()[0]?.["client_id"]).toBe(first);
    });

    it("renews the client_id after 13 months", () => {
      const collector = start();
      collector.setConsent(true);
      const first = collector.getIds().client_id;

      vi.setSystemTime(new Date("2028-01-09T12:00:00.000Z"));
      expect(collector.getIds().client_id).toBe(first);
      vi.setSystemTime(new Date("2028-01-10T12:00:00.000Z"));
      const renewed = collector.getIds().client_id;

      expect(renewed).toMatch(UUID);
      expect(renewed).not.toBe(first);
      vi.setSystemTime(new Date("2028-06-10T12:00:00.000Z"));
      expect(collector.getIds().client_id).toBe(renewed);
    });
  });

  describe("setConsent(false)", () => {
    it("stops all sends, drops the waiting events, and removes the client_id", () => {
      const collector = start();
      collector.setConsent(true);
      const { client_id: clientId } = collector.getIds();
      collector.view({ objectId: "sku-1" });

      collector.setConsent(false);
      collector.click({ objectId: "sku-1", queryId: "q-1" });
      collector.flush();
      vi.advanceTimersByTime(60_000);
      start().view({ objectId: "sku-2" });
      window.dispatchEvent(new PageTransitionEvent("pagehide"));

      expect(sends()).toEqual([]);
      expect(collector.getIds()).toEqual({});
      expect(storedValues()).not.toContain(String(clientId));
    });

    it("stops the sends of the waiting events of every index on the site", () => {
      const shopPage = start();
      shopPage.setConsent(true);
      const { client_id: clientId } = shopPage.getIds();
      const outletPage = start({ indexName: "outlet" });
      outletPage.view({ objectId: "sku-1" });

      shopPage.setConsent(false);
      vi.advanceTimersByTime(5000);
      outletPage.flush();

      expect(sends()).toEqual([]);
      expect(storedValues()).not.toContain(String(clientId));
    });

    it("keeps no session id or attribution, and searches send the session id of the API", async () => {
      start().setConsent(false);
      localStorage.clear();
      localStorage.setItem("relevan:collector:declined", "true");

      const sessionIds = await browse(start());

      expect(sends()).toEqual([]);
      expect(sessionKeys()).toEqual([]);
      expect(sessionIds).toEqual([undefined, "server-session"]);
    });

    it("removes the session id and attribution kept before the decline", async () => {
      const collector = start();
      await browse(collector);
      expect(sessionKeys()).not.toEqual([]);

      collector.setConsent(false);

      expect(sessionKeys()).toEqual([]);
    });

    it("lets a later setConsent(true) send again, with a new client_id", () => {
      const collector = start();
      collector.setConsent(true);
      const { client_id: before } = collector.getIds();
      collector.setConsent(false);

      collector.setConsent(true);
      collector.view({ objectId: "sku-1" });
      collector.flush();

      const after = sentEvents()[0]?.["client_id"];
      expect(after).toMatch(UUID);
      expect(after).not.toBe(before);
    });
  });

  describe("Global Privacy Control", () => {
    afterEach(() => {
      Reflect.deleteProperty(navigator, "globalPrivacyControl");
    });

    function turnOnGlobalPrivacyControl() {
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true });
    }

    it("stops all sends and keeps no client_id, whatever setConsent says", () => {
      turnOnGlobalPrivacyControl();
      const collector = start();

      collector.setConsent(true);
      collector.view({ objectId: "sku-1" });
      collector.flush();
      window.dispatchEvent(new PageTransitionEvent("pagehide"));

      expect(sends()).toEqual([]);
      expect(collector.getIds()).toEqual({});
      expect(storedValues()).not.toContain("client");
    });

    it("keeps no session id or attribution, and searches send the session id of the API", async () => {
      turnOnGlobalPrivacyControl();

      const sessionIds = await browse(start());

      expect(sends()).toEqual([]);
      expect(sessionKeys()).toEqual([]);
      expect(sessionIds).toEqual([undefined, "server-session"]);
    });

    it("removes the session id and attribution kept from before the shopper turned it on", async () => {
      await browse(start());
      expect(sessionKeys()).not.toEqual([]);

      turnOnGlobalPrivacyControl();
      start();

      expect(sessionKeys()).toEqual([]);
    });

    it("removes a client_id kept from before the shopper turned it on", () => {
      start().setConsent(true);
      const { client_id: clientId } = start().getIds();

      turnOnGlobalPrivacyControl();
      start();

      expect(storedValues()).not.toContain(String(clientId));
    });
  });
});
