"use client";

import { createRelevanInstantSearch } from "@relevan-dev/instantsearch";
import { Hits, InstantSearch, RefinementList, SearchBox } from "react-instantsearch";

import { type Product, ProductHit } from "./product-hit";

// Search and feedback go through the route handler at /api/relevan.
const { searchClient, insights } = createRelevanInstantSearch({ endpoint: "/api/relevan" });

export function Search() {
  return (
    <InstantSearch
      indexName={process.env["NEXT_PUBLIC_RELEVAN_INDEX"] ?? "products"}
      searchClient={searchClient}
      insights={insights}
    >
      <SearchBox placeholder="Search products" />
      <RefinementList attribute="brand" />
      <Hits<Product> hitComponent={ProductHit} />
    </InstantSearch>
  );
}
