// The feedback of the widget beyond searches: the click that it records for
// later attribution, and the conversion that a page reports after a click.

import { type PublicIndexLocation, publicIndexUrl, readStoredSessionId } from "@relevan-dev/client";

import { VERSION } from "./version.js";

/** The `X-Relevan-Integration` label of every request of the widget. */
export const INTEGRATION = `widget/${VERSION}`;

/**
 * Whether the public events route accepts a `conversion` with a label. It does
 * not yet: that is API change A1. Until then `reportConversion` sends nothing.
 */
export const CONVERSION_EVENTS_LIVE = false;

/** The route of behavior events, under the public routes of the index. */
const EVENTS_PATH = "/events";

/** The `sessionStorage` key of the last result that the reader picked in this tab. */
export const LAST_CLICK_KEY = "relevan:widget:last-click";

/** A conversion is attributed to a click from the last 30 minutes. */
const ATTRIBUTION_TTL_MS = 30 * 60 * 1000;

const MAX_LABEL_LENGTH = 200;

/** A picked result, as the attribution of a later conversion. */
export interface PickedResult {
  queryId: string;
  objectId: string;
  position: number;
}

interface StoredClick extends PickedResult {
  index: string;
  at: number;
}

/** A goal that the reader reached after a search, such as a signup. */
export interface Conversion {
  /** What the reader did, 1 to 200 characters, such as `signup`. */
  label: string;
  /** The result that led to it. Defaults to the result that the reader last picked in this tab. */
  objectId?: string;
  /** The worth of the conversion. Sent only with `currency`. */
  value?: number;
  /** The ISO 4217 code of `value`, such as `EUR`. */
  currency?: string;
}

function indexKey(location: PublicIndexLocation): string {
  return `${location.orgSlug}/${location.indexName}`;
}

function isStoredClick(value: unknown): value is StoredClick {
  return (
    typeof value === "object" &&
    value !== null &&
    "queryId" in value &&
    typeof value.queryId === "string" &&
    "objectId" in value &&
    typeof value.objectId === "string" &&
    "position" in value &&
    typeof value.position === "number" &&
    "index" in value &&
    typeof value.index === "string" &&
    "at" in value &&
    typeof value.at === "number"
  );
}

/** Keeps the picked result in this tab, so the page it opens can report a conversion. */
export function rememberPick(location: PublicIndexLocation, pick: PickedResult): void {
  const stored: StoredClick = { ...pick, index: indexKey(location), at: Date.now() };
  try {
    sessionStorage.setItem(LAST_CLICK_KEY, JSON.stringify(stored));
  } catch {
    // Storage is blocked or full. The click is sent, and only the later conversion loses it.
  }
}

/** The last result that the reader picked in this tab, if it was less than 30 minutes ago. */
export function lastPick(location: PublicIndexLocation, now: number): PickedResult | undefined {
  let stored: unknown;
  try {
    stored = JSON.parse(sessionStorage.getItem(LAST_CLICK_KEY) ?? "null");
  } catch {
    return undefined;
  }
  if (
    !isStoredClick(stored) ||
    stored.index !== indexKey(location) ||
    now - stored.at > ATTRIBUTION_TTL_MS
  ) {
    return undefined;
  }
  return { queryId: stored.queryId, objectId: stored.objectId, position: stored.position };
}

/**
 * The UBI event of a conversion, in the shape that API change A1 adds to the
 * events route: `action_name: "conversion"` and `event_attributes.relevan.label`.
 * Undefined with no session, no picked result, or a bad label.
 */
export function conversionEvent(
  location: PublicIndexLocation,
  conversion: Conversion,
  now: number,
): Record<string, unknown> | undefined {
  const label = conversion.label.trim();
  const sessionId = readStoredSessionId();
  const pick = lastPick(location, now);
  const objectId = conversion.objectId ?? pick?.objectId;
  if (label.length === 0 || label.length > MAX_LABEL_LENGTH) {
    return undefined;
  }
  if (sessionId === undefined || objectId === undefined) {
    return undefined;
  }
  const attribution = pick?.objectId === objectId ? pick : undefined;
  const priced = conversion.value !== undefined && conversion.currency !== undefined;
  return {
    action_name: "conversion",
    timestamp: new Date(now).toISOString(),
    session_id: sessionId,
    ...(attribution === undefined ? {} : { query_id: attribution.queryId }),
    event_attributes: {
      object: { object_id: objectId },
      ...(attribution === undefined ? {} : { position: { ordinal: attribution.position } }),
      relevan: {
        event_id: crypto.randomUUID(),
        label,
        ...(priced ? { value: conversion.value, currency: conversion.currency } : {}),
      },
    },
  };
}

/** Where and how conversions are sent. */
export interface ConversionTarget {
  location: PublicIndexLocation;
  publishableKey: string;
  fetch: typeof fetch;
  /** Whether the events route takes conversions. Defaults to `CONVERSION_EVENTS_LIVE`. */
  live?: boolean;
}

let warned = false;

/**
 * Sends one conversion to the events route, by a keepalive `fetch` that sets
 * the integration header and outlives the page. Resolves true when the route
 * accepted it. It never rejects.
 */
export async function sendConversion(
  target: ConversionTarget,
  conversion: Conversion,
): Promise<boolean> {
  if (!(target.live ?? CONVERSION_EVENTS_LIVE)) {
    if (!warned) {
      warned = true;
      console.info(
        "Relevan: conversions are not sent yet. A later version of the widget sends them with no change to this page.",
      );
    }
    return false;
  }
  const event = conversionEvent(target.location, conversion, Date.now());
  if (event === undefined) {
    return false;
  }
  try {
    const response = await target.fetch(`${publicIndexUrl(target.location)}${EVENTS_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": target.publishableKey,
        "x-relevan-integration": INTEGRATION,
      },
      body: JSON.stringify({ events: [event] }),
      credentials: "omit",
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}
