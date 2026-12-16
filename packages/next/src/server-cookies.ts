import { ATTRIBUTION_COOKIE, SESSION_COOKIE } from "./shared.js";

/** The session cookie lasts 30 minutes from the last search or click, as the collector session does. */
export const SESSION_MAX_AGE_SECONDS = 30 * 60;

/** A click stays in the attribution cookie for 24 hours. */
export const ATTRIBUTION_MAX_AGE_SECONDS = 24 * 60 * 60;

/** The most clicks that the attribution cookie keeps. */
const MAX_ATTRIBUTIONS = 10;

/** The longest attribution cookie value, well under the 4 KB cookie limit. */
const MAX_ATTRIBUTION_LENGTH = 2048;

/** The longest id that the cookies keep. */
const MAX_ID_LENGTH = 200;

/** A click that a later conversion can claim. */
export interface Attribution {
  index: string;
  objectId: string;
  queryId: string;
  position: number;
  /** The time of the click, in seconds since the epoch. */
  at: number;
}

/** True for an id that fits a cookie and the API: 1 to 200 characters. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

/** The value of one cookie of a `Cookie` header. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function setCookie(name: string, value: string, maxAge: number, secure: boolean): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${String(maxAge)}`,
    "SameSite=Lax",
    "HttpOnly",
  ];
  return (secure ? [...parts, "Secure"] : parts).join("; ");
}

/** The `Set-Cookie` value of the session cookie. */
export function sessionSetCookie(sessionId: string, secure: boolean): string {
  return setCookie(SESSION_COOKIE, sessionId, SESSION_MAX_AGE_SECONDS, secure);
}

function isAttribution(value: unknown): value is Attribution {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const entry: Partial<Record<keyof Attribution, unknown>> = value;
  return (
    isId(entry.index) &&
    isId(entry.objectId) &&
    isId(entry.queryId) &&
    typeof entry.position === "number" &&
    typeof entry.at === "number"
  );
}

/** The clicks in an attribution cookie value, newest first. A bad value gives none. */
export function parseAttributions(value: string | undefined, now: number): Attribution[] {
  if (value === undefined) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter(isAttribution).filter((entry) => now - entry.at < ATTRIBUTION_MAX_AGE_SECONDS)
      : [];
  } catch {
    return [];
  }
}

/** The `Set-Cookie` value of the attribution cookie with a new click first. */
export function attributionSetCookie(
  previous: Attribution[],
  click: Attribution,
  secure: boolean,
): string {
  let entries = [
    click,
    ...previous.filter((entry) => entry.objectId !== click.objectId || entry.index !== click.index),
  ].slice(0, MAX_ATTRIBUTIONS);
  while (
    entries.length > 1 &&
    encodeURIComponent(JSON.stringify(entries)).length > MAX_ATTRIBUTION_LENGTH
  ) {
    entries = entries.slice(0, -1);
  }
  return setCookie(
    ATTRIBUTION_COOKIE,
    JSON.stringify(entries),
    ATTRIBUTION_MAX_AGE_SECONDS,
    secure,
  );
}

/** The last click on an object, in `index` when it is given. A conversion with no object claims no click, so it never takes the queryId of another result. */
export function findAttribution(
  entries: Attribution[],
  objectId: string,
  index: string | undefined,
): Attribution | undefined {
  return entries.find(
    (entry) => entry.objectId === objectId && (index === undefined || entry.index === index),
  );
}

/** The queryId and position of a conversion: the given queryId, or the last click on the object. */
export function attributedSearch(
  queryId: string | undefined,
  click: Attribution | undefined,
): { queryId?: string; position?: number } {
  if (queryId !== undefined) {
    return click?.queryId === queryId ? { queryId, position: click.position } : { queryId };
  }
  return click === undefined ? {} : { queryId: click.queryId, position: click.position };
}
