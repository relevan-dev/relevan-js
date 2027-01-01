import { describe, expect, it, vi } from "vitest";

import type { SearchRequest } from "./types.js";

import { RelevanError } from "./search-client.js";
import { searchResponse } from "./test-fixtures.js";
import { type TypeaheadSearcher, isLongEnough, searchAsYouType } from "./typeahead.js";

function searcher(answer: (request: SearchRequest) => Error | undefined) {
  const search = vi.fn<TypeaheadSearcher["search"]>(async (request) => {
    const error = answer(request);
    if (error !== undefined) {
      throw error;
    }
    return searchResponse([], { queryId: `q-${request.mode ?? "none"}` });
  });
  return { client: { search }, search };
}

const modes = (search: ReturnType<typeof searcher>["search"]) =>
  search.mock.calls.map(([request]) => request.mode);

describe(searchAsYouType, () => {
  it("sends mode autocomplete when the caller sets no mode", async () => {
    const { client, search } = searcher(() => undefined);

    const response = await searchAsYouType(client, { query: "sea" });

    expect(response.searchContext.queryId).toBe("q-autocomplete");
    expect(search).toHaveBeenCalledWith({ query: "sea", mode: "autocomplete" }, {});
  });

  it.each(["search", "autocomplete"] as const)(
    "sends the mode %s of the caller, and does not fall back",
    async (mode) => {
      const { client, search } = searcher(() => new RelevanError(400, "no autocomplete field"));

      await expect(searchAsYouType(client, { query: "sea" }, { mode })).rejects.toThrow(
        "no autocomplete field",
      );
      expect(modes(search)).toEqual([mode]);
    },
  );

  it.each([400, 503])(
    "searches again in mode search after a %i, and keeps mode search for the client",
    async (status) => {
      const { client, search } = searcher((request) =>
        request.mode === "autocomplete" ? new RelevanError(status, "no autocomplete") : undefined,
      );

      const first = await searchAsYouType(client, { query: "se" });
      const second = await searchAsYouType(client, { query: "sea" });

      expect(first.searchContext.queryId).toBe("q-search");
      expect(second.searchContext.queryId).toBe("q-search");
      expect(modes(search)).toEqual(["autocomplete", "search", "search"]);
    },
  );

  it("keeps mode autocomplete when the search in mode search fails too", async () => {
    const { client, search } = searcher(() => new RelevanError(400, "bad filter"));

    await expect(searchAsYouType(client, { query: "se" })).rejects.toThrow("bad filter");
    await expect(searchAsYouType(client, { query: "sea" })).rejects.toThrow("bad filter");

    expect(modes(search)).toEqual(["autocomplete", "search", "autocomplete", "search"]);
  });

  it.each([
    ["a 429", new RelevanError(429, "slow down")],
    ["a 500", new RelevanError(500, "down")],
    ["a network error", new TypeError("Failed to fetch")],
  ])("does not fall back after %s", async (_name, error) => {
    const { client, search } = searcher(() => error);

    await expect(searchAsYouType(client, { query: "sea" })).rejects.toBe(error);
    expect(modes(search)).toEqual(["autocomplete"]);
  });

  it("does not fall back after the caller aborts the search", async () => {
    const controller = new AbortController();
    const { client, search } = searcher(() => {
      controller.abort();
      return new RelevanError(400, "no autocomplete");
    });

    await expect(
      searchAsYouType(client, { query: "sea" }, { signal: controller.signal }),
    ).rejects.toThrow("no autocomplete");
    expect(modes(search)).toEqual(["autocomplete"]);
  });
});

describe(isLongEnough, () => {
  it.each([
    ["", 0, false],
    ["   ", 1, false],
    ["s", 2, false],
    [" s ", 2, false],
    ["se", 2, true],
    ["s", 1, true],
    ["s", 0, true],
  ])("%j with a minimum of %i is %s", (query, minimum, expected) => {
    expect(isLongEnough(query, minimum)).toBe(expected);
  });
});
