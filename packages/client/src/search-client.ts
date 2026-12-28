import type { FilterValuesRequest, FilterValuesResult } from "./server-types.js";
import type { ClickEvent, SearchRequest, SearchResponse } from "./types.js";

import { type ClickErrorHandler, createTrackClick } from "./search-click.js";
import { type PublicIndexLocation, publicIndexUrl } from "./urls.js";
import { VERSION } from "./version.js";

/** The `sessionStorage` key of the session id. */
export const SESSION_STORAGE_KEY = "relevan:session";

/** The default value of the `X-Relevan-Integration` header. */
export const INTEGRATION_HEADER_VALUE = `js/${VERSION}`;

/** The options of `createRelevanSearchClient`. */
export interface RelevanSearchClientOptions extends PublicIndexLocation {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * The `X-Relevan-Integration` header of searches and clicks, `<name>/<version>`.
   * Defaults to `INTEGRATION_HEADER_VALUE`. A library on top of the client sets its own.
   */
  integration?: string;
  /**
   * Gets each click that `trackClick` did not record: a `RelevanError` for an
   * error response, the fetch error for a failed request, or an `Error` for a
   * click with no queryId or a position that is not a 0-based integer, which
   * the client does not send. Defaults to `console.warn`.
   */
  onClickError?: ClickErrorHandler;
}

/** The options of one search. */
export interface SearchOptions {
  /** Aborts the request. */
  signal?: AbortSignal;
}

/** A client for the search and click routes of one index. */
export interface RelevanSearchClient {
  /** The index that the client searches. */
  readonly location: PublicIndexLocation;
  /** Searches the index. Rejects with a `RelevanError` when the API answers with an error. */
  search(request: SearchRequest, options?: SearchOptions): Promise<SearchResponse>;
  /** Records a click on a result. It never rejects; a click it did not record goes to `onClickError`. */
  trackClick(event: ClickEvent): Promise<void>;
  /**
   * Lists the values of the filterable fields with their counts, such as the
   * facet counts of a search UI. Rejects with a `RelevanError` when the API
   * answers with an error. A client from `createRelevanClient` or
   * `createRelevanSearchClient` always has it.
   */
  filterValues?: (
    request?: FilterValuesRequest,
    options?: SearchOptions,
  ) => Promise<FilterValuesResult>;
}

/** Where a search gets its session id, and what it does with the response. */
export interface SearchSession {
  /** The session id of the search, or undefined to use the one that the API returns. */
  sessionIdForSearch(): string | undefined;
  /** Called with each response of a search that sent the session id of `sessionIdForSearch`. */
  recordSearch(response: SearchResponse): void;
}

/** An error response of the API. */
export class RelevanError extends Error {
  /** The HTTP status: 403 for a blocked origin, 402 for a used-up quota, 429 for a rate limit. */
  readonly status: number;
  /** The seconds to wait before a retry, from the `Retry-After` header of a 429. */
  readonly retryAfterSeconds: number | undefined;

  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "RelevanError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function sessionStorageOrNull(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    // A browser that blocks storage throws on access.
    return null;
  }
}

/** The search session id that the client keeps in `sessionStorage`, if any. */
export function readStoredSessionId(): string | undefined {
  try {
    return sessionStorageOrNull()?.getItem(SESSION_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the search session id in `sessionStorage`, where the clients of this package read it. */
export function writeSessionId(sessionId: string): void {
  try {
    sessionStorageOrNull()?.setItem(SESSION_STORAGE_KEY, sessionId);
  } catch {
    // The session id is only kept for this page when storage is full or blocked.
  }
}

function isSearchResponse(value: unknown): value is SearchResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (!("results" in value) || !Array.isArray(value.results) || !("searchContext" in value)) {
    return false;
  }
  const context = value.searchContext;
  return (
    typeof context === "object" &&
    context !== null &&
    "queryId" in context &&
    typeof context.queryId === "string"
  );
}

/** Whether a value has the shape of a filter-values answer. */
export function isFilterValuesResult(value: unknown): value is FilterValuesResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "count" in value &&
    typeof value.count === "number" &&
    "fields" in value &&
    typeof value.fields === "object" &&
    value.fields !== null &&
    "ranges" in value &&
    typeof value.ranges === "object" &&
    value.ranges !== null
  );
}

/** The seconds of the `Retry-After` header, if any. */
export function retryAfter(response: Response): number | undefined {
  const value = Number(response.headers.get("retry-after"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** The message of an error response of the API. */
export async function errorMessage(
  response: Response,
  fallback = `Relevan search failed with HTTP ${String(response.status)}`,
): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      return String(body.message);
    }
  } catch {
    // The body is not JSON.
  }
  return fallback;
}

/**
 * Creates a client for the search and click routes of one index, with no
 * collector. A script-tag bundle that does not collect behavior events uses
 * it to stay small. It keeps the session id of the API in `sessionStorage`,
 * and sets no cookie.
 */
export function createRelevanSearchClient(
  options: RelevanSearchClientOptions,
): RelevanSearchClient {
  return createSearchClient(options, undefined);
}

/** Posts a request to the public filter-values route of an index. */
function publicFilterValues(
  baseUrl: string,
  headers: Record<string, string>,
  doFetch: typeof fetch,
) {
  return async (request: FilterValuesRequest = {}, options?: SearchOptions) => {
    const response = await doFetch(`${baseUrl}/filter-values`, {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      credentials: "omit",
      signal: options?.signal ?? null,
    });
    if (!response.ok) {
      const fallback = `Relevan filter-values failed with HTTP ${String(response.status)}`;
      throw new RelevanError(
        response.status,
        await errorMessage(response, fallback),
        retryAfter(response),
      );
    }
    const result: unknown = await response.json();
    if (!isFilterValuesResult(result)) {
      throw new RelevanError(response.status, "Relevan filter-values returned an unknown response");
    }
    return result;
  };
}

/** The search client, with an optional session that a collector provides. */
export function createSearchClient(
  options: RelevanSearchClientOptions,
  session: SearchSession | undefined,
): RelevanSearchClient {
  const { publishableKey } = options;
  const location: PublicIndexLocation = {
    apiBaseUrl: options.apiBaseUrl,
    orgSlug: options.orgSlug,
    indexName: options.indexName,
  };
  const baseUrl = publicIndexUrl(location);
  const doFetch = options.fetch ?? (async (input, init) => fetch(input, init));
  let storedSessionId = readStoredSessionId();
  const headers = {
    "content-type": "application/json",
    "x-api-key": publishableKey,
    "x-relevan-integration": options.integration ?? INTEGRATION_HEADER_VALUE,
  };
  /** The session id of the session, or without one or without consent, the one of the API. */
  function currentSessionId(): string | undefined {
    return session?.sessionIdForSearch() ?? storedOrLatestSessionId();
  }

  /** The session id in storage, which an Ask AI turn of the tab can have started, or the one of this client. */
  function storedOrLatestSessionId(): string | undefined {
    storedSessionId = readStoredSessionId() ?? storedSessionId;
    return storedSessionId;
  }

  async function search(request: SearchRequest, searchOptions?: SearchOptions) {
    const fromSession = session?.sessionIdForSearch();
    const sessionId = fromSession ?? storedOrLatestSessionId();
    const body = { ...request, ...(sessionId === undefined ? {} : { sessionId }) };
    const response = await doFetch(`${baseUrl}/search`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      credentials: "omit",
      signal: searchOptions?.signal ?? null,
    });
    if (!response.ok) {
      throw new RelevanError(response.status, await errorMessage(response), retryAfter(response));
    }
    const result: unknown = await response.json();
    if (!isSearchResponse(result)) {
      throw new RelevanError(response.status, "Relevan search returned an unknown response");
    }
    if (fromSession !== undefined) {
      session?.recordSearch(result);
      return result;
    }
    const nextSessionId = result.searchContext.sessionId;
    if (nextSessionId && nextSessionId !== storedSessionId) {
      storedSessionId = nextSessionId;
      writeSessionId(nextSessionId);
    }
    return result;
  }

  const trackClick = createTrackClick({
    url: `${baseUrl}/feedback`,
    headers,
    doFetch,
    sessionId: currentSessionId,
    errorFor: async (response) =>
      new RelevanError(
        response.status,
        await errorMessage(response, `Relevan click failed with HTTP ${String(response.status)}`),
        retryAfter(response),
      ),
    onClickError: options.onClickError,
  });

  const filterValues = publicFilterValues(baseUrl, headers, doFetch);

  return { location, search, trackClick, filterValues };
}
