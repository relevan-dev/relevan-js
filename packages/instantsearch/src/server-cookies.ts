// The first-party cookies of the server handler: the search session, and the
// last clicks, so that a conversion on a later request finds its search.

/** The cookie of the Relevan session id. */
export const SESSION_COOKIE = "relevan_sid";
/** The cookie of the last clicks: `[objectId, queryId]` pairs, newest first. */
export const CLICKS_COOKIE = "relevan_clicks";

/** The attribution window of a conversion, as the browser collector uses. */
const MAX_AGE_SECONDS = 30 * 60;
const MAX_CLICKS = 10;
const MAX_OBJECT_ID_LENGTH = 200;
const MAX_COOKIE_LENGTH = 3000;

/** A click that the cookie keeps. */
export interface StoredClick {
  objectId: string;
  queryId: string;
}

/** The cookies of a `Cookie` header. */
export function parseCookies(header: string | null | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const equals = part.indexOf("=");
    if (equals <= 0) {
      continue;
    }
    const name = part.slice(0, equals).trim();
    try {
      cookies.set(name, decodeURIComponent(part.slice(equals + 1).trim()));
    } catch {
      // A cookie with a bad escape is not one of ours.
    }
  }
  return cookies;
}

/** The clicks of the clicks cookie, newest first. */
export function readClicks(cookies: Map<string, string>): StoredClick[] {
  try {
    const parsed: unknown = JSON.parse(cookies.get(CLICKS_COOKIE) ?? "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((pair: unknown) =>
      Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string"
        ? [{ objectId: pair[0], queryId: pair[1] }]
        : [],
    );
  } catch {
    return [];
  }
}

/** A `Set-Cookie` value: first-party, not readable by scripts, for 30 minutes. */
export function serializeCookie(name: string, value: string, secure: boolean): string {
  const flags = [`Max-Age=${String(MAX_AGE_SECONDS)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (secure) {
    flags.push("Secure");
  }
  return [`${name}=${encodeURIComponent(value)}`, ...flags].join("; ");
}

/** The clicks cookie value with the new clicks first. */
export function clicksCookieValue(previous: StoredClick[], clicks: StoredClick[]): string {
  const merged: StoredClick[] = [];
  for (const click of [...clicks].reverse().concat(previous)) {
    if (
      click.objectId.length > MAX_OBJECT_ID_LENGTH ||
      merged.some((item) => item.objectId === click.objectId)
    ) {
      continue;
    }
    merged.push(click);
  }
  let pairs = merged.slice(0, MAX_CLICKS).map(({ objectId, queryId }) => [objectId, queryId]);
  while (pairs.length > 1 && encodeURIComponent(JSON.stringify(pairs)).length > MAX_COOKIE_LENGTH) {
    pairs = pairs.slice(0, -1);
  }
  return JSON.stringify(pairs);
}
