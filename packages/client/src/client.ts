import type { ClickEvent, SearchRequest, SearchResponse } from "./types.js";

import { collectorInternals } from "./collector-internals.js";
import { type RelevanCollector, createRelevanCollector } from "./collector.js";
import { type PublicIndexLocation, publicIndexUrl } from "./urls.js";
import { VERSION } from "./version.js";

/** The `sessionStorage` key of the session id. */
export const SESSION_STORAGE_KEY = "relevan:session";

/** The default value of the `X-Relevan-Integration` header. */
export const INTEGRATION_HEADER_VALUE = `@relevan/react/${VERSION}`;

/** The options of `createRelevanClient`. */
export interface RelevanClientOptions extends PublicIndexLocation {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * The behavior event collector of the page. Searches then send its session id
   * as `sessionId` and record their results for attribution.
   */
  collector?: RelevanCollector;
  /**
   * Starts a collector for the same index, key, and fetch, and joins it to the
   * client as `collector` does. It is on `client.collector`. A given `collector` wins.
   */
  collect?: boolean;
  /**
   * The `X-Relevan-Integration` header of searches and clicks, `<name>/<version>`.
   * Defaults to `INTEGRATION_HEADER_VALUE`. A library on top of the client sets its own.
   */
  integration?: string;
}

/** The options of one search. */
export interface SearchOptions {
  /** Aborts the request. */
  signal?: AbortSignal;
}

/** A client for the public search routes of one index. */
export interface RelevanClient {
  /** The index that the client searches. */
  readonly location: PublicIndexLocation;
  /** The collector that the client joins, if any. */
  readonly collector?: RelevanCollector;
  /** Searches the index. Rejects with a `RelevanError` when the API answers with an error. */
  search(request: SearchRequest, options?: SearchOptions): Promise<SearchResponse>;
  /** Records a click on a result. It never rejects. */
  trackClick(event: ClickEvent): Promise<void>;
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

function writeSessionId(sessionId: string): void {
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

function retryAfter(response: Response): number | undefined {
  const value = Number(response.headers.get("retry-after"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      return String(body.message);
    }
  } catch {
    // The body is not JSON.
  }
  return `Relevan search failed with HTTP ${String(response.status)}`;
}

/**
 * Creates a client for the public search routes of one index. With a
 * collector, the client sends the session id of the collector. Without one, it
 * keeps the session id of the API in `sessionStorage`. It sets no cookie.
 */
export function createRelevanClient(options: RelevanClientOptions): RelevanClient {
  const { publishableKey } = options;
  const location: PublicIndexLocation = {
    apiBaseUrl: options.apiBaseUrl,
    orgSlug: options.orgSlug,
    indexName: options.indexName,
  };
  const baseUrl = publicIndexUrl(location);
  const doFetch = options.fetch ?? (async (input, init) => fetch(input, init));
  const pageCollector =
    options.collector ??
    (options.collect === true
      ? createRelevanCollector({ ...location, publishableKey, fetch: doFetch })
      : undefined);
  const collector = pageCollector === undefined ? undefined : collectorInternals(pageCollector);
  let storedSessionId = readStoredSessionId();
  const headers = {
    "content-type": "application/json",
    "x-api-key": publishableKey,
    "x-relevan-integration": options.integration ?? INTEGRATION_HEADER_VALUE,
  };

  /** The session id of the collector, or without one or without consent, the one of the API. */
  function currentSessionId(): string | undefined {
    return collector?.sessionIdForSearch() ?? storedSessionId;
  }

  async function search(request: SearchRequest, searchOptions?: SearchOptions) {
    const fromCollector = collector?.sessionIdForSearch();
    const sessionId = fromCollector ?? storedSessionId;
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
    if (fromCollector !== undefined) {
      collector?.recordSearch(result);
      return result;
    }
    const nextSessionId = result.searchContext.sessionId;
    if (nextSessionId && nextSessionId !== storedSessionId) {
      storedSessionId = nextSessionId;
      writeSessionId(nextSessionId);
    }
    return result;
  }

  async function trackClick(event: ClickEvent) {
    const sessionId = currentSessionId();
    const body = {
      actionName: "click",
      queryId: event.queryId,
      objectId: event.objectId,
      position: event.position,
      ...(sessionId === undefined ? {} : { sessionId }),
    };
    try {
      // sendBeacon cannot set the x-api-key header, so a keepalive fetch outlives the page instead.
      await doFetch(`${baseUrl}/feedback`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        credentials: "omit",
        keepalive: true,
      });
    } catch {
      // A lost click must not break the page.
    }
  }

  return {
    location,
    ...(pageCollector === undefined ? {} : { collector: pageCollector }),
    search,
    trackClick,
  };
}
