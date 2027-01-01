// The search modes of a search box: a cheap autocomplete search while the
// reader types, and a full search when the reader submits the query.

import type { SearchRequest, SearchResponse } from "./types.js";

import { RelevanError, type SearchOptions } from "./search-client.js";

/** The fewest characters of a trimmed query before a search box searches as the reader types. */
export const DEFAULT_MIN_QUERY_LENGTH = 2;

/** A client that can search, such as `createRelevanClient` or a route client. */
export interface TypeaheadSearcher {
  search(request: SearchRequest, options?: SearchOptions): Promise<SearchResponse>;
}

/** The options of `searchAsYouType`. */
export interface TypeaheadOptions extends SearchOptions {
  /**
   * The mode that the caller set. When it is set, the search uses it and does
   * not fall back. When it is not set, the search uses `autocomplete`.
   */
  mode?: SearchRequest["mode"] | undefined;
}

/** The clients whose index answered an autocomplete search with an error, and then took the same search in mode `search`. */
const withoutAutocomplete = new WeakSet<TypeaheadSearcher>();

/**
 * The HTTP statuses of an index that cannot do autocomplete: 400 when the
 * mapping has no autocompletable field, and 503 while the rebuild that adds it
 * is not done.
 */
function noAutocompleteStatus(error: unknown): boolean {
  return error instanceof RelevanError && (error.status === 400 || error.status === 503);
}

/**
 * Searches for a query that the reader is typing. Without a `mode`, it sends
 * `mode: "autocomplete"`: a prefix match with no model calls. When the index
 * answers that search with a 400 or a 503, it sends the search again in mode
 * `search`. If that search succeeds, the later searches of the same client
 * use mode `search` at once.
 */
export async function searchAsYouType(
  client: TypeaheadSearcher,
  request: Omit<SearchRequest, "mode">,
  options: TypeaheadOptions = {},
): Promise<SearchResponse> {
  const { mode, ...searchOptions } = options;
  if (mode !== undefined) {
    return client.search({ ...request, mode }, searchOptions);
  }
  if (withoutAutocomplete.has(client)) {
    return client.search({ ...request, mode: "search" }, searchOptions);
  }
  try {
    return await client.search({ ...request, mode: "autocomplete" }, searchOptions);
  } catch (error) {
    if (!noAutocompleteStatus(error) || searchOptions.signal?.aborted === true) {
      throw error;
    }
  }
  const response = await client.search({ ...request, mode: "search" }, searchOptions);
  withoutAutocomplete.add(client);
  return response;
}

/**
 * Whether a query that the reader is typing is long enough to search. An
 * empty query never is. A query that the reader submits needs only one
 * character.
 */
export function isLongEnough(query: string, minQueryLength: number): boolean {
  const length = query.trim().length;
  return length > 0 && length >= minQueryLength;
}
