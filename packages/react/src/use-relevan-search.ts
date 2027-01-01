"use client";

import {
  DEFAULT_MIN_QUERY_LENGTH,
  type RelevanClient,
  type SearchFilter,
  type SearchHit,
  type SearchRequest,
  isLongEnough,
  searchAsYouType,
} from "@relevan-dev/client";
import { useCallback, useEffect, useMemo, useState } from "react";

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
  /**
   * The mode of the searches as the reader types. Defaults to `autocomplete`,
   * a prefix match with no model calls. On an index with no autocomplete
   * field, the hook falls back to `search`. `submit` always sends `search`.
   */
  mode?: SearchRequest["mode"];
  /** The fewest characters of the trimmed query before a search as the reader types. Defaults to 2. */
  minQueryLength?: number;
}

/** The state and actions of `useRelevanSearch`. */
export interface UseRelevanSearchResult {
  query: string;
  setQuery: (query: string) => void;
  /**
   * Runs a full search in mode `search` at once, with no debounce and no
   * minimum length. Call it on Enter, on a search button, or on "see all
   * results". With a `query`, it also sets the query.
   */
  submit: (query?: string) => void;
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

/** A query that the reader submitted. Each submit is a new object, so a second submit of the same query searches again. */
interface Submission {
  query: string;
}

/**
 * The request for a trimmed query, or undefined when the query is too short to
 * search as the reader types. A submitted query searches in mode `search`.
 */
function requestFor(
  query: string,
  submitted: boolean,
  options: Pick<UseRelevanSearchOptions, "size" | "mode" | "filters"> & { minQueryLength: number },
): SearchRequest | undefined {
  if (!submitted && !isLongEnough(query, options.minQueryLength)) {
    return undefined;
  }
  const { size, filters } = options;
  const mode = submitted ? "search" : options.mode;
  return {
    query,
    ...(size === undefined ? {} : { size }),
    ...(mode === undefined ? {} : { mode }),
    ...(filters === undefined ? {} : { filters }),
  };
}

/**
 * Searches an index as the reader types, in mode `autocomplete` by default.
 * It waits `debounceMs` after the last change of the query, skips a query
 * shorter than `minQueryLength`, and aborts the request of an older query.
 * `submit` runs a full search in mode `search`.
 */
export function useRelevanSearch(options: UseRelevanSearchOptions): UseRelevanSearchResult {
  const {
    client,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    minQueryLength = DEFAULT_MIN_QUERY_LENGTH,
    size,
    mode,
  } = options;
  const [query, setQuery] = useState(options.initialQuery ?? "");
  const [submission, setSubmission] = useState<Submission | undefined>(undefined);
  const [settled, setSettled] = useState<Settled>(NOTHING);
  const filters = useStableFilters(options.filters);
  const trimmed = query.trim();

  // A new submission gives a new request, so a second submit of the same query searches again.
  const request = useMemo(
    () =>
      requestFor(trimmed, submission?.query === trimmed, { size, mode, filters, minQueryLength }),
    [trimmed, size, mode, filters, minQueryLength, submission],
  );
  const delayMs = submission?.query === trimmed ? 0 : debounceMs;

  const submit = useCallback(
    (next?: string) => {
      const text = next ?? query;
      if (next !== undefined) {
        setQuery(next);
      }
      setSubmission(text.trim().length === 0 ? undefined : { query: text.trim() });
    },
    [query],
  );

  useEffect(() => {
    if (request === undefined) {
      return;
    }
    const controller = new AbortController();
    async function run(current: SearchRequest) {
      try {
        const { mode: requestMode, ...rest } = current;
        const response = await searchAsYouType(client, rest, {
          mode: requestMode,
          signal: controller.signal,
        });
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
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, request, delayMs]);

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
    submit,
    results: shown.results,
    queryId,
    totalHits: shown.totalHits,
    isLoading: request !== undefined && !current,
    error: current ? shown.error : undefined,
    trackClick,
  };
}
