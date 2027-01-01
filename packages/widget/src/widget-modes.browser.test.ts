import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  SEARCH_URL,
  jsonResponse,
  location,
  requestJson,
  requestUrl,
  searchHit,
  searchResponse,
  wait,
} from "./test-fixtures.js";
import { type RelevanWidget, init } from "./widget.js";

const HITS = [searchHit("doc-keys", { title: "Rotate a key", url: "#keys" })];

/** A fake API that answers each search with HITS. */
function relevanApi() {
  return vi.fn<typeof fetch>(async () => jsonResponse(searchResponse(HITS, "q-1")));
}

function callsTo(fetchMock: ReturnType<typeof relevanApi>, url: string) {
  return fetchMock.mock.calls.filter(([input]) => requestUrl(input) === url);
}

function preventNavigation(event: MouseEvent) {
  event.preventDefault();
}

describe("the search modes of the widget", () => {
  let widget: RelevanWidget | undefined;

  beforeEach(() => {
    window.addEventListener("click", preventNavigation);
    sessionStorage.clear();
  });

  afterEach(() => {
    widget?.close();
    widget?.destroy();
    widget = undefined;
    window.removeEventListener("click", preventNavigation);
  });

  it("sends nothing for a query shorter than minQueryLength", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0, minQueryLength: 3 });

    widget.open("ke");
    await wait(50);
    expect(callsTo(fetchMock, SEARCH_URL)).toEqual([]);

    widget.open("key");
    await expect.element(page.getByRole("option", { name: /Rotate a key/ })).toBeVisible();
    expect(callsTo(fetchMock, SEARCH_URL).map(([, request]) => requestJson(request))).toEqual([
      { query: "key", size: 8, mode: "autocomplete" },
    ]);
  });

  it("runs a full search in mode search on Enter with no highlighted result, and then opens the first result", async () => {
    const fetchMock = relevanApi();
    const navigate = vi.fn<(url: string) => void>();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0, navigate });

    widget.open("k");
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("option", { name: /Rotate a key/ })).toBeVisible();

    expect(callsTo(fetchMock, SEARCH_URL).map(([, request]) => requestJson(request))).toEqual([
      { query: "k", size: 8, mode: "search" },
    ]);
    expect(navigate).not.toHaveBeenCalled();

    await userEvent.keyboard("{Enter}");

    expect(navigate.mock.calls).toEqual([["#keys"]]);
    expect(callsTo(fetchMock, SEARCH_URL)).toHaveLength(1);
  });

  it("keeps the mode of the caller as the reader types", async () => {
    const fetchMock = relevanApi();
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0, mode: "search" });

    widget.open("keys");
    await expect.element(page.getByRole("option", { name: /Rotate a key/ })).toBeVisible();

    expect(requestJson(callsTo(fetchMock, SEARCH_URL)[0]?.[1])).toMatchObject({ mode: "search" });
  });

  it("falls back to mode search on an index with no autocomplete field", async () => {
    const api = relevanApi();
    const fetchMock = vi.fn<typeof fetch>(async (input, request) => {
      const body = requestJson(request);
      if (
        typeof body === "object" &&
        body !== null &&
        "mode" in body &&
        body.mode === "autocomplete"
      ) {
        return jsonResponse({ message: "no autocomplete field" }, { status: 400 });
      }
      return api(input, request);
    });
    widget = init({ ...location, fetch: fetchMock, debounceMs: 0 });

    widget.open("keys");
    await expect.element(page.getByRole("option", { name: /Rotate a key/ })).toBeVisible();

    expect(
      fetchMock.mock.calls
        .filter(([input]) => requestUrl(input) === SEARCH_URL)
        .map(([, request]) => requestJson(request)),
    ).toEqual([
      { query: "keys", size: 8, mode: "autocomplete" },
      { query: "keys", size: 8, mode: "search" },
    ]);
  });
});
