import {
  type RelevanClient,
  RelevanError,
  type SearchRequest,
  type SearchResponse,
} from "@relevan-dev/client";
import { describe, expect, it, vi } from "vitest";

import { unknownFilterField, withSearchFallback } from "./search-fallback.js";

const RESPONSE: SearchResponse = {
  results: [],
  searchContext: { queryId: "query-1", sessionId: "session-1", totalHits: 0 },
};

const FILTERS = [
  { field: "version", notValues: ["1.x"] },
  { field: "lang", notValues: ["fr"] },
];

/** The error that the client throws for the real 400 body of the search route. */
function unknownField(field: string) {
  return new RelevanError(400, `Filter references unknown field '${field}'.`);
}

function fakeStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function setup(answers: (request: SearchRequest) => SearchResponse) {
  const requests: SearchRequest[] = [];
  const search = vi.fn(async (request: SearchRequest) => {
    requests.push(request);
    return answers(request);
  });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the wrapper reads only search
  const client = { search } as unknown as RelevanClient;
  const storage = fakeStorage();
  const onUnavailable = vi.fn();
  const onAvailable = vi.fn();
  const options = { storage, storageKey: "fields", onUnavailable, onAvailable };
  return {
    requests,
    storage,
    onUnavailable,
    onAvailable,
    options,
    wrapped: withSearchFallback(client, options),
    client,
  };
}

function hasFilter(request: SearchRequest, field: string): boolean {
  return request.filters?.some((filter) => filter.field === field) === true;
}

describe(unknownFilterField, () => {
  it("reads the field of the 400 of the search route", () => {
    expect(unknownFilterField(unknownField("version"))).toBe("version");
  });

  it("gives undefined for any other error", () => {
    expect(unknownFilterField(new RelevanError(400, "Bad filter."))).toBeUndefined();
    expect(
      unknownFilterField(new RelevanError(500, "Filter references unknown field 'x'.")),
    ).toBeUndefined();
    expect(unknownFilterField(new TypeError("Failed to fetch"))).toBeUndefined();
  });
});

describe(withSearchFallback, () => {
  it("searches again without the filter on a field that the index does not have", async () => {
    const { wrapped, requests, onUnavailable, onAvailable } = setup((request) => {
      if (hasFilter(request, "version")) {
        throw unknownField("version");
      }
      return RESPONSE;
    });
    await expect(wrapped.search({ query: "install", filters: FILTERS })).resolves.toBe(RESPONSE);
    expect(requests.map((request) => request.filters)).toEqual([FILTERS, [FILTERS[1]]]);
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(onAvailable).toHaveBeenCalledTimes(1);
  });

  it("leaves the field out of each later search, also after a page load", async () => {
    const { wrapped, requests, storage, options, client } = setup((request) => {
      if (hasFilter(request, "version")) {
        throw unknownField("version");
      }
      return RESPONSE;
    });
    await wrapped.search({ query: "install", filters: FILTERS });
    await wrapped.search({ query: "setup", filters: FILTERS });
    expect(requests).toHaveLength(3);
    expect(requests[2]?.filters).toEqual([FILTERS[1]]);
    expect(storage.values.get("fields")).toBe('["version"]');

    const reloaded = withSearchFallback(client, options);
    await reloaded.search({ query: "again", filters: FILTERS });
    expect(requests).toHaveLength(4);
    expect(requests[3]?.filters).toEqual([FILTERS[1]]);
  });

  it("drops each unknown field in turn, and sends no filters when none is left", async () => {
    const { wrapped, requests } = setup((request) => {
      const field = request.filters?.[0]?.field;
      if (field !== undefined) {
        throw unknownField(field);
      }
      return RESPONSE;
    });
    await wrapped.search({ query: "install", filters: FILTERS });
    expect(requests.map((request) => request.filters)).toEqual([FILTERS, [FILTERS[1]], undefined]);
    expect(requests[2]).not.toHaveProperty("filters");
  });

  it("does not retry for an unknown field that no filter of the search names", async () => {
    const { wrapped, requests, onUnavailable } = setup(() => {
      throw unknownField("category");
    });
    const answer = await wrapped.search({ query: "install", filters: FILTERS });
    expect(answer.results).toEqual([]);
    expect(requests).toHaveLength(1);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a 401", new RelevanError(401, "Invalid publishable key.")],
    ["a 500", new RelevanError(500, "Internal error.")],
    ["a network error", new TypeError("Failed to fetch")],
  ])("answers with no results and reports %s", async (_name, error) => {
    const { wrapped, onUnavailable, onAvailable } = setup(() => {
      throw error;
    });
    const answer = await wrapped.search({ query: "install" });
    expect(answer.results).toEqual([]);
    expect(answer.searchContext.totalHits).toBe(0);
    expect(onUnavailable).toHaveBeenCalledWith(error);
    expect(onAvailable).not.toHaveBeenCalled();
  });
});
