// Names and shapes that the server entry and the client entry share. Nothing
// here is secret.

import type { SearchRequest } from "@relevan-dev/client";

import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of every request from this package. */
export const INTEGRATION_HEADER_VALUE = `next/${VERSION}`;

/** The path of the route handler that the components call by default. */
export const DEFAULT_ROUTE = "/api/relevan";

/** The first-party cookie that holds the Relevan session id. */
export const SESSION_COOKIE = "relevan_sid";

/** The first-party cookie that holds the recent clicks, so a conversion finds its search. */
export const ATTRIBUTION_COOKIE = "relevan_attr";

/**
 * A request header from the browser: `storage` means the reader declined the
 * cookie, so the route reads the session id from the body and sets no cookie.
 */
export const SESSION_MODE_HEADER = "x-relevan-session";

/** The body of `POST {route}/search`. */
export interface RouteSearchBody extends SearchRequest {
  /** The index, when the route allows more than one. */
  index?: string;
  /** The session id, only when the reader declined the cookie. */
  sessionId?: string;
}

/** The body of `POST {route}/click`. */
export interface RouteClickBody {
  index?: string;
  queryId: string;
  objectId: string;
  /** The 0-based position of the result in the response. */
  position: number;
  /** The session id of the search, when the page has it. */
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

/** The body of `POST {route}/conversion`. */
export interface RouteConversionBody extends ConversionEvent {
  sessionId?: string;
}
