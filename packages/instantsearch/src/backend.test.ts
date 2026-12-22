import type { SearchResponse } from "@relevan-dev/client";

import { describe, expect, it, vi } from "vitest";

import { readQueries } from "./algolia-request.js";
import {
  type FilterValues,
  type FilterValuesQuery,
  type SearchBackend,
  answerQueries,
  createValuesDebounce,
} from "./backend.js";
import { PRODUCTS, PRODUCT_VALUES, searchResponse } from "./test-fixtures.js";

function queries(query: string, facets: string[] = ["brand"]) {
  return readQueries([{ indexName: "products", params: { query, hitsPerPage: 20, facets } }]);
}

/** A backend whose calls are logged in order, with searches that answer when `answer` is called. */
function fakeBackend(debounceMs?: number) {
  const log: string[] = [];
  const pending: (() => void)[] = [];
  const filterValues = vi.fn(async (_indexName: string, request: FilterValuesQuery) => {
    log.push(`values ${request.query ?? "(no query)"}`);
    return Promise.resolve<FilterValues>(PRODUCT_VALUES);
  });
  const backend: SearchBackend = {
    search: async (_indexName, request) =>
      // oxlint-disable-next-line promise/avoid-new -- the test answers each search when it chooses
      new Promise<SearchResponse>((resolve) => {
        log.push(`search ${request.query}`);
        pending.push(() => {
          log.push(`answer ${request.query}`);
          resolve(searchResponse(PRODUCTS, { queryId: `q-${request.query}` }));
        });
      }),
    filterValues,
    warn: vi.fn(),
    ...(debounceMs === undefined ? {} : { debounce: createValuesDebounce(debounceMs) }),
  };
  const answerAll = async () => {
    await vi.waitFor(() => {
      expect(pending.length).toBeGreaterThan(0);
    });
    for (const answer of pending.splice(0)) {
      answer();
    }
  };
  return { backend, filterValues, log, answerAll };
}

describe(answerQueries, () => {
  it("asks for the facet counts of the query after the search has answered", async () => {
    const { backend, filterValues, log, answerAll } = fakeBackend();

    const answer = answerQueries(queries("boots"), backend);
    await answerAll();
    const { results } = await answer;

    expect(log).toEqual(["search boots", "answer boots", "values boots"]);
    expect(filterValues).toHaveBeenCalledWith("products", {
      query: "boots",
      fields: ["brand"],
      size: 10,
    });
    expect(results[0]).toMatchObject({ queryID: "q-boots", facets: { brand: { Acme: 1 } } });
  });

  it("leaves an empty query out of the filter-values request", async () => {
    const { backend, filterValues } = fakeBackend();

    await answerQueries(queries("  "), backend);

    expect(filterValues).toHaveBeenCalledTimes(1);
    expect(filterValues.mock.calls[0]?.[1]).not.toHaveProperty("query");
  });

  it("sends the query with a search for facet values", async () => {
    const { backend, filterValues } = fakeBackend();
    const facetSearch = readQueries([
      {
        indexName: "products",
        type: "facet",
        facet: "brand",
        params: { query: "boots", facetQuery: "ac" },
      },
    ]);

    const { results } = await answerQueries(facetSearch, backend);

    expect(filterValues).toHaveBeenCalledWith("products", {
      query: "boots",
      fields: ["brand"],
      size: 100,
    });
    expect(results[0]).toMatchObject({ facetHits: [{ value: "Acme" }] });
  });

  it("skips the facet counts of a search that a newer one replaced while the reader typed", async () => {
    const { backend, filterValues, answerAll } = fakeBackend(200);

    const first = answerQueries(queries("bo"), backend);
    await answerAll();
    await expect(first).resolves.toMatchObject({ results: [{ facets: { brand: { Acme: 1 } } }] });

    const second = answerQueries(queries("boo"), backend);
    await answerAll();
    const third = answerQueries(queries("boot"), backend);
    await answerAll();

    await expect(second).resolves.toMatchObject({ results: [{ facets: { brand: { Acme: 1 } } }] });
    await third;
    expect(filterValues.mock.calls.map(([, request]) => request.query)).toEqual(["bo", "boot"]);
  });

  it("does not wait after a pause in typing", async () => {
    const { backend, filterValues, answerAll } = fakeBackend(60_000);

    const answer = answerQueries(queries("boots"), backend);
    await answerAll();
    await answer;

    expect(filterValues).toHaveBeenCalledTimes(1);
  });
});
