import { describe, expect, it } from "vitest";

import { readQueries, readQuery } from "./algolia-request.js";

describe(readQuery, () => {
  it("reads the query, the page, and the page size", () => {
    const query = readQuery({
      indexName: "products",
      params: { query: "shoe", page: 2, hitsPerPage: 12 },
    });

    expect(query).toMatchObject({ indexName: "products", query: "shoe", page: 2, hitsPerPage: 12 });
    expect(query.unsupported).toEqual([]);
  });

  it("caps the page size at the Relevan maximum of 100", () => {
    expect(readQuery({ params: { hitsPerPage: 500 } }).hitsPerPage).toBe(100);
  });

  it("turns facet filters into term and terms filters", () => {
    const query = readQuery({
      params: { facetFilters: [["brand:Acme", "brand:Zenith"], "category:Shoes", "inStock:true"] },
    });

    expect(query.filters).toEqual([
      { field: "brand", values: ["Acme", "Zenith"] },
      { field: "category", value: "Shoes" },
      { field: "inStock", value: true },
    ]);
  });

  it("keeps a value with a colon and an escaped leading dash", () => {
    const query = readQuery({ params: { facetFilters: ["time:10:30", String.raw`tag:\-sale`] } });

    expect(query.filters).toEqual([
      { field: "time", value: "10:30" },
      { field: "tag", value: "-sale" },
    ]);
  });

  it("reports a negated filter and an OR across attributes as unsupported", () => {
    const query = readQuery({
      params: { facetFilters: ["-brand:Acme", ["brand:Acme", "color:red"]] },
    });

    expect(query.filters).toEqual([]);
    expect(query.unsupported).toHaveLength(2);
  });

  it("merges numeric filters into one range for each attribute", () => {
    const query = readQuery({
      params: { numericFilters: ["price>=10", "price<=100", "rating=5", "year:2000 TO 2010"] },
    });

    expect(query.filters).toEqual([
      { field: "price", gte: 10, lte: 100 },
      { field: "rating", value: 5 },
      { field: "year", gte: 2000, lte: 2010 },
    ]);
  });

  it("reports a numeric not-equal and the filters string as unsupported", () => {
    const query = readQuery({ params: { numericFilters: ["price!=10"], filters: "brand:Acme" } });

    expect(query.filters).toEqual([]);
    expect(query.unsupported).toEqual(['filters "brand:Acme"', 'numericFilters "price!=10"']);
  });

  it("reads the facets, a wildcard, and a facet search", () => {
    expect(readQuery({ params: { facets: ["brand", "price"] } }).facets).toEqual([
      "brand",
      "price",
    ]);
    expect(readQuery({ params: { facets: "*" } }).facets).toBe("all");
    expect(
      readQuery({ type: "facet", facet: "brand", params: { facetQuery: "ac" } }).facetSearch,
    ).toEqual({
      facetName: "brand",
      facetQuery: "ac",
      maxFacetHits: 10,
    });
  });
});

describe(readQueries, () => {
  it("reads an InstantSearch array and an algoliasearch 5 request list", () => {
    expect(
      readQueries([{ indexName: "a" }, { indexName: "b" }]).map((query) => query.indexName),
    ).toEqual(["a", "b"]);
    expect(readQueries({ requests: [{ indexName: "c", query: "x" }] })[0]).toMatchObject({
      indexName: "c",
      query: "x",
    });
  });
});
