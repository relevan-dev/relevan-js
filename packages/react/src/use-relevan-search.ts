"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { RelevanClient } from "./client.js";
import type { SearchFilter, SearchHit, SearchRequest } from "./types.js";

import { DEFAULT_DEBOUNCE_MS } from "./search-defaults.js";

/** The options of `useRelevanSearch`. */
export interface UseRelevanSearchOptions {
  /** The client from `createRelevanClient`. Create it once, outside the render. */
  client: RelevanClient;
  /** The wait after the last change of the query before a search. Defaults to 150 ms. */
  debounceMs?: number;
  /** The query at the first render. */
  initialQuery?: string;
  /** The number of results. The API default applies when it is not set. */
  size?: number;
  /** The filters of each search. */
  filters?: SearchFilter[];
  /** The search mode. The API default applies when it is not set. */
  mode?: SearchRequest["mode"];
}

/** The state and actions of `useRelevanSearch`. */
export interface UseRelevanSearchResult {
  query: string;
  setQuery: (query: string) => void;
  /** The results of the last search that finished. */
  results: SearchHit[];
  /** The queryId of the search that returned `results`. */
  queryId: string | undefined;
  /** The number of documents that match the query, past the returned page. */
  totalHits: number;
  /** True from a change of the query until its search finishes. */
  isLoading: boolean;
  error: Error | undefined;
  /** Records a click on a result. `position` is the 0-based index of the hit in `results`. */
  trackClick: (hit: SearchHit, position: number) => void;
}

/** The last finished search. `client` is the client that ran it, so results never outlive a change of client. */
interface Settled {
  client: RelevanClient | undefined;
  request: SearchRequest | undefined;
  results: SearchHit[];
  queryId: string | undefined;
  totalHits: number;
  error: Error | undefined;
}

const NOTHING: Settled = {
  client: undefined,
  request: undefined,
  results: [],
  queryId: undefined,
  totalHits: 0,
  error: undefined,
};

/** Keeps the same array while the filters stay equal, so a new array literal on each render does not search again. */
function useStableFilters(filters: SearchFilter[] | undefined): SearchFilter[] | undefined {
  const [stable, setStable] = useState(filters);
  if (JSON.stringify(filters) !== JSON.stringify(stable)) {
    setStable(filters);
  }
  return stable;
}

/**
 * Searches an index as the reader types. It waits `debounceMs` after the last
 * change of the query, and aborts the request of an older query.
 */
export function useRelevanSearch(options: UseRelevanSearchOptions): UseRelevanSearchResult {
  const { client, debounceMs = DEFAULT_DEBOUNCE_MS, size, mode } = options;
  const [query, setQuery] = useState(options.initialQuery ?? "");
  const [settled, setSettled] = useState<Settled>(NOTHING);
  const filters = useStableFilters(options.filters);
  const trimmed = query.trim();

  const request = useMemo((): SearchRequest | undefined => {
    if (trimmed.length === 0) {
      return undefined;
    }
    return {
      query: trimmed,
      ...(size === undefined ? {} : { size }),
      ...(mode === undefined ? {} : { mode }),
      ...(filters === undefined ? {} : { filters }),
    };
  }, [trimmed, size, mode, filters]);

  useEffect(() => {
    if (request === undefined) {
      return;
    }
    const controller = new AbortController();
    async function run(current: SearchRequest) {
      try {
        const response = await client.search(current, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setSettled({
            client,
            request: current,
            results: response.results,
            queryId: response.searchContext.queryId,
            totalHits: response.searchContext.totalHits,
            error: undefined,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const reason = error instanceof Error ? error : new Error(String(error));
          setSettled((previous) => ({
            ...(previous.client === client ? previous : NOTHING),
            client,
            request: current,
            error: reason,
          }));
        }
      }
    }
    const timer = setTimeout(() => {
      void run(request);
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, request, debounceMs]);

  const current = settled.client === client && settled.request === request;
  const shown = request === undefined || settled.client !== client ? NOTHING : settled;
  const { queryId } = shown;
  const trackClick = useCallback(
    (hit: SearchHit, position: number) => {
      if (queryId !== undefined) {
        void client.trackClick({ queryId, objectId: hit.id, position });
      }
    },
    [client, queryId],
  );

  return {
    query,
    setQuery,
    results: shown.results,
    queryId,
    totalHits: shown.totalHits,
    isLoading: request !== undefined && !current,
    error: current ? shown.error : undefined,
    trackClick,
  };
}
