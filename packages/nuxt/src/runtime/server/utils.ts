// The server utils that the module imports by itself in `server/`.

import type {
  RelevanServerClient,
  SearchResponse,
  ServerSearchRequest,
} from "@relevan-dev/client/server";

import {
  type EventHandler,
  type H3Event,
  appendResponseHeader,
  defineEventHandler,
  getRequestHeader,
  getRequestProtocol,
  toWebRequest,
} from "h3";

import { defaultIndex, relevanServerConfig, useRelevanServer } from "./config.js";
import {
  attributedSearch,
  findAttribution,
  isId,
  parseAttributions,
  readCookie,
  sessionSetCookie,
} from "./cookies.js";
import { handleRelevanRoute } from "./route.js";
import { ATTRIBUTION_COOKIE, SESSION_COOKIE } from "./shared.js";

/** The options of `defineRelevanHandler`. Each one replaces its value of `relevan` in nuxt.config. */
export interface RelevanHandlerOptions {
  /** The index that the route searches. Defaults to `relevan.index`, or `RELEVAN_INDEX`. */
  index?: string;
  /** More indexes that the page may name in a request. The page can name no other index. */
  indexes?: string[];
  /** The server client. Defaults to `useRelevanServer(event)`. */
  client?: RelevanServerClient;
  /** The id of the logged-in user of a request, if any, such as from your auth session. Relevan stores only its hash. */
  customerId?: (event: H3Event) => string | undefined | Promise<string | undefined>;
  /** Changes each search before it runs, such as to add the partition or a filter of the user. */
  transformSearch?: (
    search: ServerSearchRequest,
    context: { index: string; event: H3Event },
  ) => ServerSearchRequest | Promise<ServerSearchRequest>;
  /** Accept conversions that the page posts to `{route}/conversion`. Defaults to true. */
  conversions?: boolean;
  /** Keep the session id in the `relevan_sid` cookie. Defaults to true. */
  sessionCookie?: boolean;
}

/**
 * The handler of the Relevan route, for `server/api/relevan/[...path].post.ts`
 * when the module's own route is off (`relevan: { serverHandler: false }`),
 * such as to pass `customerId`. It serves `POST /search`, `/click`, and
 * `/conversion` with the secret key of the server.
 */
export function defineRelevanHandler(options: RelevanHandlerOptions = {}): EventHandler {
  return defineEventHandler(async (event) => {
    const config = relevanServerConfig(event);
    const { customerId, transformSearch } = options;
    return handleRelevanRoute(toWebRequest(event), {
      index: options.index ?? (config.index === "" ? undefined : config.index),
      indexes: options.indexes ?? config.indexes,
      client: () => options.client ?? useRelevanServer(event),
      ...(customerId === undefined ? {} : { customerId: async () => customerId(event) }),
      ...(transformSearch === undefined
        ? {}
        : { transformSearch: async (search, index) => transformSearch(search, { index, event }) }),
      conversions: options.conversions ?? config.conversions,
      sessionCookie: options.sessionCookie ?? config.sessionCookie,
    });
  });
}

/** A conversion from server code. */
export interface ServerConversionEvent {
  /** A short name of the conversion, such as `purchase` or `signup`. */
  label?: string;
  /** The result that converted. Its last click gives the queryId and the position. */
  objectId?: string;
  /** The search that led to the conversion, when the code knows it. */
  queryId?: string;
  /** The index. Defaults to the index of the last click on `objectId`, or the default index. */
  index?: string;
  /** The id of the logged-in user, as on the search. */
  customerId?: string;
  /** The session id, when the request has no `relevan_sid` cookie. */
  sessionId?: string;
}

/** The options of `reportConversion`. */
export interface ReportConversionOptions {
  /** The server client. Defaults to `useRelevanServer(event)`. */
  client?: RelevanServerClient;
}

/**
 * Reports a conversion, such as a purchase or a signup, from a server route.
 * It takes the session id from the `relevan_sid` cookie, and the queryId, the
 * position, and the index from the last click on `objectId`, so one line is
 * enough: `await reportConversion(event, { objectId, label: "purchase" })`.
 *
 * It never throws: a lost conversion must not break a checkout. It resolves to
 * false, with a warning in the log, when Relevan did not take the conversion.
 */
export async function reportConversion(
  event: H3Event,
  conversion: ServerConversionEvent,
  options: ReportConversionOptions = {},
): Promise<boolean> {
  try {
    const cookieHeader = getRequestHeader(event, "cookie");
    const fromCookie = readCookie(cookieHeader, SESSION_COOKIE);
    const sessionId = conversion.sessionId ?? (isId(fromCookie) ? fromCookie : undefined);
    const attributions = parseAttributions(
      readCookie(cookieHeader, ATTRIBUTION_COOKIE),
      Math.floor(Date.now() / 1000),
    );
    const named = conversion.index ?? defaultIndex(event);
    const click =
      conversion.objectId === undefined
        ? undefined
        : findAttribution(attributions, conversion.objectId, named);
    const index = named ?? click?.index;
    if (index === undefined) {
      throw new Error("reportConversion() needs an index, or RELEVAN_INDEX.");
    }
    const searchPart = attributedSearch(conversion.queryId, click);
    if (
      searchPart.queryId === undefined &&
      sessionId === undefined &&
      conversion.customerId === undefined
    ) {
      throw new Error("the conversion has no search, session, or customer to tie it to");
    }
    const client = options.client ?? useRelevanServer(event);
    await client.conversion(index, {
      ...(conversion.label === undefined ? {} : { label: conversion.label }),
      ...(conversion.objectId === undefined ? {} : { objectId: conversion.objectId }),
      ...searchPart,
      ...(sessionId === undefined ? {} : { sessionId }),
      ...(conversion.customerId === undefined ? {} : { customerId: conversion.customerId }),
    });
    return true;
  } catch (error) {
    console.warn("@relevan-dev/nuxt: the conversion was not reported:", error);
    return false;
  }
}

/** A search from server code. */
export interface RelevanServerSearch extends ServerSearchRequest {
  /** The index. Defaults to `relevan.index`, or `RELEVAN_INDEX`. */
  index?: string;
}

/** The options of `relevanSearch`. */
export interface RelevanSearchOptions {
  /** The server client. Defaults to `useRelevanServer(event)`. */
  client?: RelevanServerClient;
  signal?: AbortSignal;
}

/**
 * Searches an index from a server route, with the session id of the
 * `relevan_sid` cookie, and keeps the session id of the response in the
 * cookie. Pass the response to `<RelevanResults>`, which reports a click on a
 * result with its queryId.
 */
export async function relevanSearch(
  event: H3Event,
  request: RelevanServerSearch,
  options: RelevanSearchOptions = {},
): Promise<SearchResponse> {
  const { index = defaultIndex(event), ...body } = request;
  if (index === undefined) {
    throw new Error("relevanSearch() needs an index, or RELEVAN_INDEX.");
  }
  const config = relevanServerConfig(event);
  const fromCookie = config.sessionCookie
    ? readCookie(getRequestHeader(event, "cookie"), SESSION_COOKIE)
    : undefined;
  const sessionId = body.sessionId ?? (isId(fromCookie) ? fromCookie : undefined);
  const client = options.client ?? useRelevanServer(event);
  const response = await client.search(
    index,
    { ...body, ...(sessionId === undefined ? {} : { sessionId }) },
    options.signal === undefined ? {} : { signal: options.signal },
  );
  const next = response.searchContext.sessionId;
  if (config.sessionCookie && isId(next) && !event.node.res.headersSent) {
    appendResponseHeader(
      event,
      "set-cookie",
      sessionSetCookie(next, getRequestProtocol(event) === "https"),
    );
  }
  return response;
}
