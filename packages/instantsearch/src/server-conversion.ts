import type { ServerConversionInput } from "./server-handler.js";

import { SESSION_COOKIE, parseCookies, readClicks } from "./server-cookies.js";
import { type RouteContext, idOrUndefined } from "./server-routes.js";

/** Where the cookies of a conversion come from: a request, its headers, or a `Cookie` header value. */
export type CookieSource =
  | Request
  | { get(name: string): string | null }
  | string
  | null
  | undefined;

function cookieHeader(from: CookieSource): string | null {
  if (typeof from === "string" || from === null || from === undefined) {
    return from ?? null;
  }
  return from instanceof Request ? from.headers.get("cookie") : from.get("cookie");
}

/** The result, search, and session of a conversion: the given ones, else the ones of the cookies. */
async function attributionOf(
  context: RouteContext,
  from: CookieSource,
  event: ServerConversionInput,
) {
  const cookies = parseCookies(cookieHeader(from));
  const clicks = readClicks(cookies);
  const click =
    event.objectId === undefined
      ? clicks[0]
      : clicks.find((item) => item.objectId === event.objectId);
  const customerId =
    event.customerId ??
    (from instanceof Request ? idOrUndefined(await context.customerId?.(from)) : undefined);
  return {
    objectId: event.objectId ?? click?.objectId,
    queryId: event.queryId ?? click?.queryId,
    sessionId: event.sessionId ?? idOrUndefined(cookies.get(SESSION_COOKIE)),
    customerId,
  };
}

/** Sends a conversion that server code reports. Resolves to true when Relevan took it. */
export async function reportServerConversion(
  context: RouteContext,
  from: CookieSource,
  event: ServerConversionInput,
): Promise<boolean> {
  const indexName =
    event.indexName ?? (context.indexes.length === 1 ? context.indexes[0] : undefined);
  if (indexName === undefined) {
    context.warn("reportConversion needs an indexName when the handler has more than one index.");
    return false;
  }
  const found = await attributionOf(context, from, event);
  if (
    found.queryId === undefined &&
    found.sessionId === undefined &&
    found.customerId === undefined
  ) {
    context.warn(
      "reportConversion found no queryId, session, or customerId, so Relevan cannot tie the conversion to a search.",
    );
    return false;
  }
  const defined = Object.fromEntries(
    Object.entries({ label: event.label, ...found }).filter(([, value]) => value !== undefined),
  );
  try {
    await context.client.conversion(indexName, defined);
    return true;
  } catch (error) {
    context.warn(`Relevan did not take a conversion: ${String(error)}`);
    return false;
  }
}
