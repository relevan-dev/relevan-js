// Loads the built script-tag bundle, as a customer page does. The global setup
// of the browser tests builds it to `dist/` first.

import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import {
  SEARCH_URL,
  jsonResponse,
  requestUrl,
  searchHit,
  searchResponse,
} from "./test-fixtures.js";

const BUNDLE_URL = "/dist/relevan-widget.js";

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
  document.head.append(script);
  await promise;
}

describe("the script-tag bundle", () => {
  afterEach(() => {
    window.RelevanWidget?.destroy?.();
    vi.restoreAllMocks();
  });

  it("starts the widget from the data attributes of its script tag", async () => {
    const fetchMock = vi
      .spyOn(window, "fetch")
      .mockImplementation(async () =>
        jsonResponse(
          searchResponse([searchHit("doc-1", { title: "Install", url: "#install" })], "q-1"),
        ),
      );

    await loadScriptTag({
      "data-relevan-key": "relevan_pub_test",
      "data-relevan-org": "acme",
      "data-relevan-index": "docs",
      "data-relevan-api": "https://api.example.test",
      "data-relevan-placeholder": "Search the docs",
    });

    const button = page.getByRole("button", { name: /Search the docs/ });
    await expect.element(button).toBeVisible();
    expect(document.querySelector("relevan-search")?.hasAttribute("floating")).toBe(true);

    window.RelevanWidget?.open?.("install");
    await expect.element(page.getByRole("option", { name: /Install/ })).toBeVisible();
    expect(fetchMock.mock.calls.map(([input]) => requestUrl(input))).toEqual([SEARCH_URL]);
  });
});
