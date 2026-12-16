// Answers the InstantSearch requests of one multi-search from a Relevan search
// and filter-values backend. The browser runs it with a publishable key, and the
// server handler runs it with a secret key.

import type { SearchFilter, SearchRequest, SearchResponse } from "@relevan-dev/client";

import { type InstantSearchQuery, MAX_FROM } from "./algolia-request.js";
import {
  type AlgoliaFacetSearchResult,
  type AlgoliaResult,
  algoliaResult,
  facetSearchResult,
} from "./algolia-response.js";

/** The part of a filter-values result that the adapter reads. */
export interface FilterValues {
  count: number;
  fields: Record<
    string,
    { values: { value: string | boolean; count: number }[]; complete: boolean }
  >;
  ranges: Record<string, { min: number | string | null; max: number | string | null }>;
}

/** A filter-values request. */
export interface FilterValuesQuery {
  fields?: string[];
  size?: number;
  filters?: SearchFilter[];
}

/** The Relevan calls that answer InstantSearch. */
export interface SearchBackend {
  /** Searches an index. Resolves to undefined for an index that the backend cannot search. */
  search(indexName: string, request: SearchRequest): Promise<SearchResponse | undefined>;
  /** Lists facet values. Without it, the results carry no facet counts. */
  filterValues?: (indexName: string, request: FilterValuesQuery) => Promise<FilterValues>;
  /** Reports the parameters that Relevan cannot apply, once each. */
  warn(message: string): void;
}

/** The answer to one multi-search. */
export interface MultiSearchAnswer {
  results: (AlgoliaResult | AlgoliaFacetSearchResult)[];
  /** The session id of the last Relevan search, if one ran. */
  sessionId?: string;
}

function filterValuesQuery(query: InstantSearchQuery): FilterValuesQuery {
  const fields = query.facetSearch ? [query.facetSearch.facetName] : query.facets;
  return {
    ...(Array.isArray(fields) ? { fields } : {}),
    size: query.facetSearch ? 100 : query.maxValuesPerFacet,
    ...(query.filters.length === 0 ? {} : { filters: query.filters }),
  };
}

/** Runs the Relevan calls of each query. Identical filter-values calls run once. */
export async function answerQueries(
  queries: InstantSearchQuery[],
  backend: SearchBackend,
): Promise<MultiSearchAnswer> {
  const valueCalls = new Map<string, Promise<FilterValues>>();
  let sessionId: string | undefined;

  function filterValues(query: InstantSearchQuery): Promise<FilterValues> | undefined {
    const wantsValues = query.facetSearch !== undefined || query.facets !== undefined;
    if (!wantsValues) {
      return undefined;
    }
    if (backend.filterValues === undefined) {
      backend.warn("Facet counts need the server handler of @relevan-dev/instantsearch/server.");
      return undefined;
    }
    const request = filterValuesQuery(query);
    const key = JSON.stringify([query.indexName, request]);
    const call = valueCalls.get(key) ?? backend.filterValues(query.indexName, request);
    valueCalls.set(key, call);
    return call;
  }

  async function answer(query: InstantSearchQuery) {
    for (const parameter of query.unsupported) {
      backend.warn(
        `Relevan does not apply the InstantSearch parameter ${parameter}. It is left out of the search.`,
      );
    }
    if (query.facetSearch !== undefined) {
      return facetSearchResult(query, await filterValues(query));
    }
    const from = query.page * query.hitsPerPage;
    const runSearch = query.hitsPerPage > 0 && query.query.trim() !== "" && from <= MAX_FROM;
    const [response, values] = await Promise.all([
      runSearch
        ? backend.search(query.indexName, {
            query: query.query,
            size: query.hitsPerPage,
            ...(from === 0 ? {} : { from }),
            ...(query.filters.length === 0 ? {} : { filters: query.filters }),
          })
        : undefined,
      filterValues(query),
    ]);
    if (response !== undefined) {
      sessionId = response.searchContext.sessionId;
    }
    return algoliaResult(query, response, values);
  }

  const results = await Promise.all(queries.map(answer));
  return { results, ...(sessionId === undefined ? {} : { sessionId }) };
}
