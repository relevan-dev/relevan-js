// Loads the built script-tag bundle, as a customer page does. The global setup
// of the browser tests builds it to `dist/` first.

import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EVENTS_URL, parseBatch } from "./collector-test-helpers.js";

const BUNDLE_URL = "/dist/relevan-collector.js";

const loaded: HTMLScriptElement[] = [];

async function loadScriptTag(attributes: Record<string, string>): Promise<void> {
  const script = document.createElement("script");
  script.src = BUNDLE_URL;
  for (const [name, value] of Object.entries(attributes)) {
    script.setAttribute(name, value);
  }
  const { promise, resolve, reject } = Promise.withResolvers<undefined>();
  script.addEventListener("load", () => {
    resolve(undefined);
  });
  script.addEventListener("error", () => {
    reject(new Error(`${BUNDLE_URL} did not load`));
  });
  loaded.push(script);
  document.head.append(script);
  await promise;
}

describe("the script-tag bundle", () => {
  let beacon: MockInstance<Navigator["sendBeacon"]>;

  beforeEach(() => {
    localStorage.clear();
    beacon = vi.spyOn(navigator, "sendBeacon").mockReturnValue(true);
  });

  afterEach(() => {
    window.relevan?.stop();
    delete window.relevan;
    for (const script of loaded.splice(0)) {
      script.remove();
    }
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("starts a collector from the data attributes of its script tag", async () => {
    await loadScriptTag({
      "data-relevan-key": "relevan_pub_test",
      "data-relevan-org": "acme",
      "data-relevan-index": "shop",
      "data-relevan-api": "https://api.example.test",
    });

    window.relevan?.click({ objectId: "sku-1", queryId: "q-1", position: 2 });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, body] = beacon.mock.calls[0] ?? [];
    expect(url).toBe(EVENTS_URL);
    const batch = parseBatch(body);
    expect(batch.api_key).toBe("relevan_pub_test");
    expect(batch.events).toMatchObject([
      {
        action_name: "click",
        query_id: "q-1",
        event_attributes: { object: { object_id: "sku-1" }, position: { ordinal: 2 } },
      },
    ]);
  });

  it("tags every event with the experiment of its script tag", async () => {
    await loadScriptTag({
      "data-relevan-key": "relevan_pub_test",
      "data-relevan-org": "acme",
      "data-relevan-index": "shop",
      "data-relevan-api": "https://api.example.test",
      "data-relevan-experiment-name": "algolia-ab",
      "data-relevan-experiment-arm": "relevan",
    });

    window.relevan?.view({ objectId: "sku-1" });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    const [, body] = beacon.mock.calls[0] ?? [];
    expect(parseBatch(body).events).toMatchObject([
      { event_attributes: { relevan: { experiment: { name: "algolia-ab", arm: "relevan" } } } },
    ]);
  });

  it("sends to the Relevan API when the tag names no API", async () => {
    await loadScriptTag({
      "data-relevan-key": "relevan_pub_test",
      "data-relevan-org": "acme",
      "data-relevan-index": "shop",
    });

    window.relevan?.view({ objectId: "sku-1" });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));

    expect(beacon.mock.calls[0]?.[0]).toBe(
      "https://api.relevan.dev/v1/public/acme/indexes/shop/events",
    );
  });

  it("starts no collector when an attribute is missing", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue(undefined);

    await loadScriptTag({ "data-relevan-org": "acme", "data-relevan-index": "shop" });

    expect(window.relevan).toBeUndefined();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("data-relevan-key"));
  });

  it("calls no built-in newer than ES2020, so Safari 15 runs it", async () => {
    const response = await fetch(BUNDLE_URL);
    const bundle = await response.text();

    const newer = [
      ".toSorted(",
      ".toReversed(",
      ".toSpliced(",
      ".findLast(",
      ".findLastIndex(",
      ".at(",
      ".with(",
      "Object.hasOwn(",
      "structuredClone(",
      "Object.groupBy(",
      "Promise.withResolvers(",
    ].filter((name) => bundle.includes(name));

    expect(response.ok).toBe(true);
    expect(newer).toEqual([]);
  });
});
