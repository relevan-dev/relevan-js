import type { RelevanServerClient } from "@relevan-dev/client/server";

import { attributedSearch, findAttribution, isId, parseAttributions } from "./server-cookies.js";
import { defaultIndex, relevan } from "./server-env.js";
import { type CookieSource, requestCookie } from "./server-request-cookies.js";
import { ATTRIBUTION_COOKIE, type ConversionEvent, SESSION_COOKIE } from "./shared.js";

/** A conversion from server code. */
export interface ServerConversionEvent extends ConversionEvent {
  /** The id of the logged-in user, as on the search. */
  customerId?: string;
  /** The session id, when the request has no `relevan_sid` cookie. */
  sessionId?: string;
}

/** The options of `reportConversion`. */
export interface ReportConversionOptions extends CookieSource {
  /** The server client. Defaults to `relevan()`. */
  client?: RelevanServerClient;
}

/**
 * Reports a conversion, such as a purchase or a signup, from a server action
 * or a route handler. It takes the session id from the `relevan_sid` cookie,
 * and the queryId, the position, and the index from the last click on
 * `objectId`, so one line
 * is enough: `await reportConversion({ objectId, label: "purchase" })`.
 *
 * It never throws: a lost conversion must not break a checkout. It resolves to
 * false, with a warning in the log, when Relevan did not take the conversion.
 */
export async function reportConversion(
  event: ServerConversionEvent,
  options: ReportConversionOptions = {},
): Promise<boolean> {
  try {
    const fromCookie = await requestCookie(SESSION_COOKIE, options);
    const sessionId = event.sessionId ?? (isId(fromCookie) ? fromCookie : undefined);
    const attributions = parseAttributions(
      await requestCookie(ATTRIBUTION_COOKIE, options),
      Math.floor(Date.now() / 1000),
    );
    const named = event.index ?? defaultIndex();
    const click =
      event.objectId === undefined
        ? undefined
        : findAttribution(attributions, event.objectId, named);
    const index = named ?? click?.index;
    if (index === undefined) {
      throw new Error("reportConversion() needs an index, or RELEVAN_INDEX.");
    }
    const searchPart = attributedSearch(event.queryId, click);
    if (
      searchPart.queryId === undefined &&
      sessionId === undefined &&
      event.customerId === undefined
    ) {
      throw new Error("the conversion has no search, session, or customer to tie it to");
    }
    const client = options.client ?? relevan();
    await client.conversion(index, {
      ...(event.label === undefined ? {} : { label: event.label }),
      ...(event.objectId === undefined ? {} : { objectId: event.objectId }),
      ...searchPart,
      ...(sessionId === undefined ? {} : { sessionId }),
      ...(event.customerId === undefined ? {} : { customerId: event.customerId }),
    });
    return true;
  } catch (error) {
    console.warn("@relevan-dev/next: the conversion was not reported:", error);
    return false;
  }
}
