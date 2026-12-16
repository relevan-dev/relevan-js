import {
  type ClickEvent,
  type RelevanClient,
  RelevanError,
  type SearchOptions,
  type SearchRequest,
  type SearchResponse,
} from "@relevan-dev/client";

import {
  type ConversionEvent,
  DEFAULT_ROUTE,
  type RouteClickBody,
  type RouteConversionBody,
  type RouteSearchBody,
  SESSION_MODE_HEADER,
} from "./shared.js";

/** The `sessionStorage` key of the session id when the reader declined the cookie. */
export const ROUTE_SESSION_STORAGE_KEY = "relevan:next-session";

/** The options of `createRelevanRouteClient`. */
export interface RelevanRouteClientOptions {
  /** The path of the route handler. Defaults to `/api/relevan`. */
  route?: string;
  /** The index, when the route serves more than one. */
  index?: string;
  /**
   * Keep the session id in the first-party `relevan_sid` cookie of the route.
   * Defaults to true. Set it to false when the reader declines cookies: the
   * client then keeps the session id in `sessionStorage` for the tab.
   */
  sessionCookie?: boolean;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** A click, with the session id of the search when the page has it. */
export interface RouteClickEvent extends ClickEvent {
  sessionId?: string;
}

/**
 * A client of the `@relevan-dev/client` shape that calls the route handler of
 * the app instead of Relevan. It works with `useRelevanSearch` and
 * `relevanDocSearchProps` of `@relevan-dev/react`.
 */
export interface RelevanRouteClient extends RelevanClient {
  /** The path of the route handler. */
  readonly route: string;
  /** Records a click through the route. It never rejects. */
  trackClick(event: RouteClickEvent): Promise<void>;
  /** Reports a conversion through the route. It never rejects, and resolves to false when the route refused it. */
  reportConversion(event: ConversionEvent): Promise<boolean>;
}

function storage(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

function isSearchResponse(value: unknown): value is SearchResponse {
  if (typeof value !== "object" || value === null || !("searchContext" in value)) {
    return false;
  }
  const context: unknown = value.searchContext;
  return (
    "results" in value &&
    Array.isArray(value.results) &&
    typeof context === "object" &&
    context !== null &&
    "queryId" in context &&
    typeof context.queryId === "string"
  );
}

async function messageOf(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      return String(body.message);
    }
  } catch {
    // The body is not JSON.
  }
  return `The Relevan route failed with HTTP ${String(response.status)}`;
}

/** Creates a client that searches and reports feedback through the route handler of the app. */
export function createRelevanRouteClient(
  options: RelevanRouteClientOptions = {},
): RelevanRouteClient {
  const route = (options.route ?? DEFAULT_ROUTE).replace(/\/$/, "");
  const { index } = options;
  const cookie = options.sessionCookie !== false;
  const doFetch = options.fetch ?? (async (input, init) => fetch(input, init));
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(cookie ? {} : { [SESSION_MODE_HEADER]: "storage" }),
  };

  function storedSessionId(): string | undefined {
    return cookie ? undefined : (storage()?.getItem(ROUTE_SESSION_STORAGE_KEY) ?? undefined);
  }

  async function post(action: string, body: object, init: RequestInit): Promise<Response> {
    const sessionId = storedSessionId();
    return doFetch(`${route}/${action}`, {
      ...init,
      method: "POST",
      headers,
      credentials: "same-origin",
      body: JSON.stringify({
        ...(index === undefined ? {} : { index }),
        ...(sessionId === undefined ? {} : { sessionId }),
        ...body,
      }),
    });
  }

  async function search(request: SearchRequest, searchOptions?: SearchOptions) {
    const body: RouteSearchBody = request;
    const response = await post("search", body, { signal: searchOptions?.signal ?? null });
    if (!response.ok) {
      throw new RelevanError(response.status, await messageOf(response));
    }
    const result: unknown = await response.json();
    if (!isSearchResponse(result)) {
      throw new RelevanError(response.status, "The Relevan route returned an unknown response");
    }
    if (!cookie && result.searchContext.sessionId) {
      try {
        storage()?.setItem(ROUTE_SESSION_STORAGE_KEY, result.searchContext.sessionId);
      } catch {
        // Storage is full or blocked: the session lasts for this page only.
      }
    }
    return result;
  }

  async function trackClick(event: RouteClickEvent) {
    const body: RouteClickBody = event;
    try {
      // A keepalive fetch outlives the page when the click navigates away.
      await post("click", body, { keepalive: true });
    } catch {
      // A lost click must not break the page.
    }
  }

  async function reportConversion(event: ConversionEvent) {
    const body: RouteConversionBody = event;
    try {
      return (await post("conversion", body, { keepalive: true })).ok;
    } catch {
      return false;
    }
  }

  return {
    route,
    location: { apiBaseUrl: route, orgSlug: "", indexName: index ?? "" },
    search,
    trackClick,
    reportConversion,
  };
}
