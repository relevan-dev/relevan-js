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
  query?: string;
  fields?: string[];
  size?: number;
  filters?: SearchFilter[];
}

/** The debounce of filter-values calls, in milliseconds, when no option sets it. */
export const DEFAULT_FACET_DEBOUNCE_MS = 150;

const MAX_REMEMBERED_VALUES = 10;

/** Debounces the filter-values calls of the multi-searches of one reader. */
export interface ValuesDebounce {
  /** Marks the start of a multi-search, and returns its ticket. */
  start(): number;
  /**
   * After the searches of a multi-search, waits out the debounce while the
   * reader types. Resolves false when a newer multi-search started meanwhile:
   * InstantSearch shows the newer answer, so this one skips its filter-values calls.
   */
  settle(ticket: number): Promise<boolean>;
  /** Keeps the facet values of a request, by its key apart from the query. */
  remember(key: string, values: FilterValues): void;
  /** The facet values of the last request with the key, which a skipped call reuses. */
  recall(key: string): FilterValues | undefined;
}

/**
 * Debounces the filter-values calls of the multi-searches of one reader. A
 * multi-search that starts within `delayMs` of the one before it waits
 * `delayMs` after its searches, and skips its filter-values calls if a newer
 * one started meanwhile. A multi-search after a pause waits for nothing.
 */
export function createValuesDebounce(delayMs = DEFAULT_FACET_DEBOUNCE_MS): ValuesDebounce {
  let latest = 0;
  let lastStart = Number.NEGATIVE_INFINITY;
  const typing = new Set<number>();
  const remembered = new Map<string, FilterValues>();
  return {
    start() {
      const now = Date.now();
      latest += 1;
      if (delayMs > 0 && now - lastStart < delayMs) {
        typing.add(latest);
      }
      lastStart = now;
      return latest;
    },
    async settle(ticket) {
      if (typing.delete(ticket)) {
        // oxlint-disable-next-line promise/avoid-new -- setTimeout has no promise form in the browser
        await new Promise((resolve) => {
          setTimeout(resolve, delayMs);
        });
      }
      return ticket === latest;
    },
    remember(key, values) {
      remembered.delete(key);
      remembered.set(key, values);
      const [oldest] = remembered.keys();
      if (remembered.size > MAX_REMEMBERED_VALUES && oldest !== undefined) {
        remembered.delete(oldest);
      }
    },
    recall: (key) => remembered.get(key),
  };
}

/** The Relevan calls that answer InstantSearch. */
export interface SearchBackend {
  /** Searches an index. Resolves to undefined for an index that the backend cannot search. */
  search(indexName: string, request: SearchRequest): Promise<SearchResponse | undefined>;
  /** Lists facet values. Without it, the results carry no facet counts. */
  filterValues?: (indexName: string, request: FilterValuesQuery) => Promise<FilterValues>;
  /** Debounces the filter-values calls. Without it, every multi-search makes its calls. */
  debounce?: ValuesDebounce;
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
  const text = query.query.trim();
  return {
    ...(text === "" ? {} : { query: text }),
    ...(Array.isArray(fields) ? { fields } : {}),
    size: query.facetSearch ? 100 : query.maxValuesPerFacet,
    ...(query.filters.length === 0 ? {} : { filters: query.filters }),
  };
}

function wantsValues(query: InstantSearchQuery): boolean {
  return query.facetSearch !== undefined || query.facets !== undefined;
}

/**
 * Runs the Relevan calls of each query. The searches run first. The
 * filter-values calls run after every search has answered, never beside one,
 * so a query embedding that a search computed is in the cache of the API when
 * filter-values reads it. Identical filter-values calls run once.
 */
export async function answerQueries(
  queries: InstantSearchQuery[],
  backend: SearchBackend,
): Promise<MultiSearchAnswer> {
  // A search for facet values answers a typed facet query, so it is not debounced.
  const debounced = queries.some((query) => wantsValues(query) && query.facetSearch === undefined);
  const ticket = debounced ? backend.debounce?.start() : undefined;
  for (const query of queries) {
    for (const parameter of query.unsupported) {
      backend.warn(
        `Relevan does not apply the InstantSearch parameter ${parameter}. It is left out of the search.`,
      );
    }
  }

  const responses = await Promise.all(
    queries.map(async (query) => {
      const from = query.page * query.hitsPerPage;
      const runSearch =
        query.facetSearch === undefined &&
        query.hitsPerPage > 0 &&
        query.query.trim() !== "" &&
        from <= MAX_FROM;
      return runSearch
        ? backend.search(query.indexName, {
            query: query.query,
            size: query.hitsPerPage,
            ...(from === 0 ? {} : { from }),
            ...(query.filters.length === 0 ? {} : { filters: query.filters }),
          })
        : undefined;
    }),
  );

  const values = await valuesOf(queries, backend, ticket);

  let sessionId: string | undefined;
  const results = queries.map((query, index) => {
    if (query.facetSearch !== undefined) {
      return facetSearchResult(query, values[index]);
    }
    const response = responses[index];
    if (response !== undefined) {
      sessionId = response.searchContext.sessionId;
    }
    return algoliaResult(query, response, values[index]);
  });
  return { results, ...(sessionId === undefined ? {} : { sessionId }) };
}

/** The filter-values answer of each query, after the searches. */
async function valuesOf(
  queries: InstantSearchQuery[],
  backend: SearchBackend,
  ticket: number | undefined,
): Promise<(FilterValues | undefined)[]> {
  if (!queries.some(wantsValues)) {
    return [];
  }
  const { filterValues, debounce } = backend;
  if (filterValues === undefined) {
    backend.warn("Facet counts need the server handler of @relevan-dev/instantsearch/server.");
    return [];
  }
  const current = debounce === undefined || ticket === undefined || (await debounce.settle(ticket));

  const calls = new Map<string, Promise<FilterValues | undefined>>();
  const call = async (query: InstantSearchQuery): Promise<FilterValues | undefined> => {
    const request = filterValuesQuery(query);
    const { query: _text, ...scope } = request;
    const scopeKey = JSON.stringify([query.indexName, scope]);
    if (!current && query.facetSearch === undefined) {
      return debounce?.recall(scopeKey);
    }
    const key = JSON.stringify([query.indexName, request]);
    const existing = calls.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const pending = (async () => {
      const answer = await filterValues(query.indexName, request);
      debounce?.remember(scopeKey, answer);
      return answer;
    })();
    calls.set(key, pending);
    return pending;
  };

  return Promise.all(queries.map(async (query) => (wantsValues(query) ? call(query) : undefined)));
}
