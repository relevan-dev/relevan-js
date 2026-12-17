// Names and shapes of the route that `@relevan-dev/nuxt` serves, or that any
// server can serve with the same paths and bodies. Nothing here is secret.

import type { ClickEvent, SearchRequest } from "@relevan-dev/client";

import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of the requests that this package sends to Relevan. */
export const INTEGRATION_HEADER_VALUE = `vue/${VERSION}`;

/** The path of the route that the components call by default. */
export const DEFAULT_ROUTE = "/api/relevan";

/**
 * A request header from the browser: `storage` means the reader declined the
 * cookie, so the route reads the session id from the body and sets no cookie.
 */
export const SESSION_MODE_HEADER = "x-relevan-session";

/** A click on a result, with the session id and the index of its search when the page has them. */
export interface ResultClickEvent extends ClickEvent {
  /** The session id of the search, from `searchContext.sessionId`. */
  sessionId?: string;
}

/** A conversion that the page reports, such as a signup or a purchase. */
export interface ConversionEvent {
  /** A short name of the conversion, such as `signup`. */
  label?: string;
  /** The result that converted. Its last click gives the queryId and the position. */
  objectId?: string;
  /** The search that led to the conversion, when the page knows it. */
  queryId?: string;
  /** The index, when the route allows more than one. */
  index?: string;
}

/** The body of `POST {route}/search`. */
export interface RouteSearchBody extends SearchRequest {
  /** The index, when the route allows more than one. */
  index?: string;
  /** The session id, only when the reader declined the cookie. */
  sessionId?: string;
}
