import { describe, expect, it } from "vitest";

import { readQuery } from "./algolia-request.js";
import { algoliaHit, algoliaResult, facetSearchResult } from "./algolia-response.js";
import { PRODUCTS, PRODUCT_VALUES, searchHit, searchResponse } from "./test-fixtures.js";

const TAGS = { highlightPreTag: "__ais-highlight__", highlightPostTag: "__/ais-highlight__" };

describe(algoliaHit, () => {
  it("keeps the document, sets objectID, and highlights the matched terms", () => {
    const query = readQuery({ params: { query: "shoe", ...TAGS } });
    const hit = algoliaHit(PRODUCTS[0] ?? searchHit("", {}), query);

    expect(hit).toMatchObject({
      objectID: "sku-1",
      title: "Red running shoe",
      brand: "Acme",
      price: 80,
    });
    expect(hit._highlightResult["title"]).toEqual({
      value: "Red running __ais-highlight__shoe__/ais-highlight__",
      matchLevel: "full",
      matchedWords: ["shoe"],
      fullyHighlighted: false,
    });
    expect(hit._highlightResult["brand"]).toMatchObject({ value: "Acme", matchLevel: "none" });
  });

  it("cuts a snippet around the first match", () => {
    const words = Array.from({ length: 30 }, (_value, index) => `word${String(index)}`);
    words[20] = "shoe";
    const query = readQuery({ params: { attributesToSnippet: ["body:6"], ...TAGS } });
    const hit = algoliaHit(searchHit("doc", { body: words.join(" ") }, ["shoe"]), query);

    expect(hit._snippetResult?.["body"]?.value).toBe(
      "…word18 word19 __ais-highlight__shoe__/ais-highlight__ word21 word22 word23…",
    );
  });
});

describe(algoliaResult, () => {
  it("carries the queryId, the counts, and the pages", () => {
    const query = readQuery({
      indexName: "products",
      params: { query: "shoe", hitsPerPage: 1, page: 1 },
    });
    const result = algoliaResult(
      query,
      searchResponse(PRODUCTS, { queryId: "q-1", totalHits: 2 }),
      undefined,
    );

    expect(result).toMatchObject({
      queryID: "q-1",
      nbHits: 2,
      nbPages: 2,
      page: 1,
      hitsPerPage: 1,
      index: "products",
    });
  });

  it("stops the pages at the 500 results that Relevan pages through", () => {
    const query = readQuery({ params: { query: "shoe", hitsPerPage: 100 } });
    const result = algoliaResult(
      query,
      searchResponse([], { queryId: "q", totalHits: 10_000 }),
      undefined,
    );

    expect(result.nbPages).toBe(6);
  });

  it("builds facet counts and range stats from filter values", () => {
    const query = readQuery({ params: { query: "shoe", facets: ["brand", "price"] } });
    const result = algoliaResult(query, undefined, PRODUCT_VALUES);

    expect(result.facets).toEqual({ brand: { Acme: 1, Zenith: 1 }, price: {} });
    expect(result.facets_stats).toEqual({ price: { min: 80, max: 120, avg: 100, sum: 0 } });
    expect(result.queryID).toBeUndefined();
  });
});

describe(facetSearchResult, () => {
  it("returns the values that contain the facet query, highlighted", () => {
    const query = readQuery({ params: { facetName: "brand", facetQuery: "ze", ...TAGS } });

    expect(facetSearchResult(query, PRODUCT_VALUES).facetHits).toEqual([
      { value: "Zenith", highlighted: "__ais-highlight__Ze__/ais-highlight__nith", count: 1 },
    ]);
  });
});
