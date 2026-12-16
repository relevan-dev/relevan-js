// An `insightsClient` for the InstantSearch insights middleware. InstantSearch
// calls it with the search-insights methods. The client turns the click and
// conversion methods into Relevan feedback, and answers the user token methods
// so that the middleware loads no Algolia script.

import type { ConversionFeedback, FeedbackSink } from "./feedback.js";

import { findAttribution, recordAttributions } from "./attribution.js";

/** The search-insights version that the client acts as. 2.6 and later need no `init` call. */
const INSIGHTS_VERSION = "2.17.2";

/** The `insightsClient` function, as InstantSearch calls it. */
export interface RelevanInsightsClient {
  (method: string, ...args: unknown[]): void;
  version: string;
}

interface Payload {
  index: string;
  queryID: string | undefined;
  objectIDs: string[];
  positions: (number | undefined)[];
  eventName: string | undefined;
  eventSubtype: string | undefined;
  currency: string | undefined;
  objectData: Record<string, unknown>[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTokenCallback(
  value: unknown,
): value is (error: null, token: string | undefined) => void {
  return typeof value === "function";
}

function isTokenListener(value: unknown): value is (token: string | undefined) => void {
  return typeof value === "function";
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readPayload(value: unknown): Payload | undefined {
  if (!isRecord(value) || !Array.isArray(value["objectIDs"])) {
    return undefined;
  }
  const positions = Array.isArray(value["positions"]) ? value["positions"] : [];
  const objectData = Array.isArray(value["objectData"]) ? value["objectData"] : [];
  return {
    index: optionalString(value["index"]) ?? "",
    queryID: optionalString(value["queryID"]),
    objectIDs: value["objectIDs"].filter((id): id is string => typeof id === "string"),
    positions: positions.map((position: unknown) =>
      typeof position === "number" ? position : undefined,
    ),
    eventName: optionalString(value["eventName"]),
    eventSubtype: optionalString(value["eventSubtype"]),
    currency: optionalString(value["currency"]),
    objectData: objectData.map((item: unknown) => (isRecord(item) ? item : {})),
  };
}

const CLICK_METHODS = new Set(["clickedObjectIDsAfterSearch", "clickedObjectIDs"]);

const CONVERSION_METHODS: Record<string, ConversionFeedback["kind"]> = {
  convertedObjectIDsAfterSearch: "conversion",
  convertedObjectIDs: "conversion",
  purchasedObjectIDsAfterSearch: "purchase",
  purchasedObjectIDs: "purchase",
  addedToCartObjectIDsAfterSearch: "add_to_cart",
  addedToCartObjectIDs: "add_to_cart",
};

function sendClicks(sink: FeedbackSink, payload: Payload): void {
  const clicks = payload.objectIDs.flatMap((objectId, index) => {
    const position = payload.positions[index];
    // InstantSearch counts positions from 1, across pages. Relevan counts from 0.
    const fromEvent =
      payload.queryID === undefined || position === undefined
        ? undefined
        : { queryId: payload.queryID, position: position - 1 };
    const attribution = fromEvent ?? findAttribution(payload.index, objectId);
    return attribution === undefined ? [] : [{ objectId, ...attribution }];
  });
  recordAttributions(
    payload.index,
    clicks.map(({ objectId, queryId, position }) => ({
      objectId,
      attribution: { queryId, position },
    })),
  );
  for (const click of clicks) {
    sink.click(payload.index, click);
  }
}

function kindOf(method: string, payload: Payload): ConversionFeedback["kind"] | undefined {
  if (payload.eventSubtype === "purchase") {
    return "purchase";
  }
  if (payload.eventSubtype === "addToCart") {
    return "add_to_cart";
  }
  return CONVERSION_METHODS[method];
}

function sendConversions(
  sink: FeedbackSink,
  kind: ConversionFeedback["kind"],
  payload: Payload,
): void {
  for (const [index, objectId] of payload.objectIDs.entries()) {
    const data = payload.objectData[index] ?? {};
    const queryId = optionalString(data["queryID"]) ?? payload.queryID;
    const price = typeof data["price"] === "number" ? data["price"] : Number(data["price"]);
    const quantity = typeof data["quantity"] === "number" ? data["quantity"] : 1;
    sink.conversion(payload.index, {
      kind,
      objectId,
      ...(queryId === undefined ? {} : { queryId }),
      ...(payload.eventName === undefined ? {} : { label: payload.eventName }),
      ...(Number.isFinite(price) && payload.currency !== undefined
        ? { value: price * quantity, currency: payload.currency, quantity }
        : {}),
    });
  }
}

/**
 * Creates the `insightsClient` that turns InstantSearch events into Relevan
 * feedback: `clickedObjectIDsAfterSearch` becomes a click with the queryId
 * and the 0-based position, and the conversion, purchase, and add-to-cart
 * methods become conversions. View and filter events are left out.
 */
export function createInsightsClient(sink: FeedbackSink): RelevanInsightsClient {
  let userToken: string | undefined;
  let onTokenChange: ((token: string | undefined) => void) | undefined;

  function insightsClient(method: string, ...args: unknown[]): void {
    const [payload, extra] = args;
    if (method === "getUserToken") {
      if (isTokenCallback(extra)) {
        extra(null, userToken);
      }
      return;
    }
    if (method === "setUserToken") {
      userToken =
        typeof payload === "string" || typeof payload === "number" ? String(payload) : undefined;
      onTokenChange?.(userToken);
      return;
    }
    if (method === "onUserTokenChange") {
      onTokenChange = isTokenListener(payload) ? payload : undefined;
      if (isRecord(extra) && extra["immediate"] === true) {
        onTokenChange?.(userToken);
      }
      return;
    }
    const event = readPayload(payload);
    if (event === undefined) {
      return;
    }
    const kind = kindOf(method, event);
    if (CLICK_METHODS.has(method)) {
      sendClicks(sink, event);
    } else if (kind !== undefined) {
      sendConversions(sink, kind, event);
    }
  }
  insightsClient.version = INSIGHTS_VERSION;
  return insightsClient;
}
