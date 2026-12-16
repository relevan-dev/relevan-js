import type {
  RelevanServerClient,
  SearchResponse,
  ServerSearchRequest,
} from "@relevan-dev/client/server";

import { SESSION_MAX_AGE_SECONDS, isId } from "./server-cookies.js";
import { defaultIndex, relevan } from "./server-env.js";
import { type CookieSource, requestCookie, trySetCookie } from "./server-request-cookies.js";
import { SESSION_COOKIE } from "./shared.js";

/** A search from server code. */
export interface ServerSearch extends ServerSearchRequest {
  /** The index. Defaults to `RELEVAN_INDEX`. */
  index?: string;
}

/** The options of `search`. */
export interface ServerSearchOptions extends CookieSource {
  /** The server client. Defaults to `relevan()`. */
  client?: RelevanServerClient;
  signal?: AbortSignal;
}

/**
 * Searches an index from a server component, a server action, or a route
 * handler, with the session id of the `relevan_sid` cookie. Pass the response
 * to `<SearchResults>`, which reports a click on a result with its queryId.
 */
export async function search(
  request: ServerSearch,
  options: ServerSearchOptions = {},
): Promise<SearchResponse> {
  const { index = defaultIndex(), ...body } = request;
  if (index === undefined) {
    throw new Error("search() needs an index, or RELEVAN_INDEX.");
  }
  const fromCookie = await requestCookie(SESSION_COOKIE, options);
  const sessionId = body.sessionId ?? (isId(fromCookie) ? fromCookie : undefined);
  const client = options.client ?? relevan();
  const response = await client.search(
    index,
    { ...body, ...(sessionId === undefined ? {} : { sessionId }) },
    options.signal === undefined ? {} : { signal: options.signal },
  );
  const next = response.searchContext.sessionId;
  if (options.cookieHeader === undefined && isId(next) && next !== fromCookie) {
    await trySetCookie(SESSION_COOKIE, next, SESSION_MAX_AGE_SECONDS);
  }
  return response;
}
