// The feedback that the adapter sends, and where it goes: the server handler, or
// with a publishable key, the public feedback route and the collector.

import type { RelevanClient } from "@relevan-dev/client";

import { findAttribution } from "./attribution.js";

/** A click on a result. */
export interface ClickFeedback {
  queryId: string;
  objectId: string;
  /** The 0-based position of the result across the pages of the search. */
  position: number;
}

/** A conversion, a purchase, or an add-to-cart of a result. */
export interface ConversionFeedback {
  kind: "conversion" | "purchase" | "add_to_cart";
  objectId?: string;
  queryId?: string;
  position?: number;
  /** A short name of the conversion, such as `signup`. At most 200 characters. */
  label?: string;
  orderId?: string;
  quantity?: number;
  /** The price of the line, with `currency`. */
  value?: number;
  currency?: string;
}

/** Sends the feedback of InstantSearch. It never throws. */
export interface FeedbackSink {
  click(indexName: string, event: ClickFeedback): void;
  conversion(indexName: string, event: ConversionFeedback): void;
}

const MAX_LABEL_LENGTH = 200;

/** The feedback event that the browser posts to the server handler. */
export type WireFeedbackEvent =
  | { actionName: "click"; queryId: string; objectId: string; position: number }
  | {
      actionName: "conversion";
      objectId?: string;
      queryId?: string;
      position?: number;
      label?: string;
    };

/** Fills in the queryId and position of a conversion from the result it is about. */
export function withAttribution(indexName: string, event: ConversionFeedback): ConversionFeedback {
  if (event.objectId === undefined) {
    return event;
  }
  const attribution = findAttribution(indexName, event.objectId);
  if (
    attribution === undefined ||
    (event.queryId !== undefined && event.queryId !== attribution.queryId)
  ) {
    return event;
  }
  return { ...attribution, ...event };
}

function labelOf(event: ConversionFeedback): string | undefined {
  const label = event.label ?? (event.kind === "conversion" ? undefined : event.kind);
  return label === undefined || label.length === 0 ? undefined : label.slice(0, MAX_LABEL_LENGTH);
}

/** The conversion event that the server handler takes. An add-to-cart is not a conversion. */
export function wireConversion(event: ConversionFeedback): WireFeedbackEvent | undefined {
  if (event.kind === "add_to_cart") {
    return undefined;
  }
  const label = labelOf(event);
  return {
    actionName: "conversion",
    ...(event.objectId === undefined ? {} : { objectId: event.objectId }),
    ...(event.queryId === undefined ? {} : { queryId: event.queryId }),
    ...(event.position === undefined ? {} : { position: event.position }),
    ...(label === undefined ? {} : { label }),
  };
}

/** Posts feedback to the server handler. */
export function endpointSink(
  post: (indexName: string, events: WireFeedbackEvent[]) => void,
): FeedbackSink {
  return {
    click: (indexName, event) => {
      post(indexName, [{ actionName: "click", ...event }]);
    },
    conversion: (indexName, event) => {
      const wire = wireConversion(withAttribution(indexName, event));
      if (wire !== undefined) {
        post(indexName, [wire]);
      }
    },
  };
}

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Sends feedback with a publishable key. A click goes to the public feedback
 * route. A publishable key cannot send a conversion to that route, so a
 * conversion or a purchase goes to the collector as a purchase, and an
 * add-to-cart as an add-to-cart. Both are stored at the low tier.
 */
export function publicSink(client: RelevanClient, warn: (message: string) => void): FeedbackSink {
  const ownIndex = client.location.indexName;
  return {
    click: (indexName, event) => {
      if (indexName === ownIndex) {
        void client.trackClick(event);
      }
    },
    conversion: (indexName, raw) => {
      const event = withAttribution(indexName, raw);
      const { collector } = client;
      if (indexName !== ownIndex || event.objectId === undefined) {
        return;
      }
      if (collector === undefined) {
        warn(
          "Conversions with a publishable key need the collector: create the client with collect: true.",
        );
        return;
      }
      const line = {
        objectId: event.objectId,
        ...(event.queryId === undefined ? {} : { queryId: event.queryId }),
        ...(event.position === undefined ? {} : { position: event.position }),
        ...(event.quantity === undefined ? {} : { quantity: event.quantity }),
      };
      const price =
        event.value === undefined || event.currency === undefined
          ? {}
          : { value: event.value, currency: event.currency };
      if (event.kind === "add_to_cart") {
        collector.addToCart({ ...line, ...price });
        return;
      }
      collector.purchase({
        orderId: event.orderId ?? randomId(),
        ...(event.currency === undefined ? {} : { currency: event.currency }),
        items: [{ ...line, ...(event.value === undefined ? {} : { value: event.value }) }],
      });
    },
  };
}
