// The browser collector of behavior events. This module and its imports use no
// React, so a page without React loads it from `@relevan/react/collector`.

import type { SearchResponse } from "./types.js";

import { type Attribution, findAttribution, recordAttributions } from "./collector-attribution.js";
import {
  type CartEvent,
  type PurchaseEvent,
  addToCartEvent,
  purchaseEvents,
} from "./collector-commerce.js";
import { type CollectorIds, blocked, createConsentedQueue } from "./collector-consent.js";
import { type ExperimentOption, withExperiment } from "./collector-experiment.js";
import { type ImpressionEvent, createImpressionTracker } from "./collector-impressions.js";
import {
  type UbiActionName,
  type UbiEvent,
  registerCollectorInternals,
} from "./collector-internals.js";
import { QUEUE_KEY_PREFIX } from "./collector-queue.js";
import { currentSessionId, randomId } from "./collector-session.js";
import { type PublicIndexLocation, publicIndexUrl } from "./urls.js";

export type { CollectorIds } from "./collector-consent.js";
export type { CartEvent, PurchaseEvent, PurchaseLine } from "./collector-commerce.js";
export type { ImpressionEvent } from "./collector-impressions.js";
export type { UbiEvent } from "./collector-internals.js";
export type { RelevanExperiment } from "./collector-experiment.js";

/** The options of `createRelevanCollector`. */
export interface RelevanCollectorOptions extends PublicIndexLocation, ExperimentOption {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /**
   * The fetch function of the sends while the page is open, and of a send as
   * the page hides that `sendBeacon` refuses. Defaults to the global `fetch`.
   */
  fetch?: typeof fetch;
}

/**
 * A shopper action on one product or document. Without a `queryId`, the
 * collector takes the search that showed the object in this session, if it was
 * less than 30 minutes ago.
 */
export interface ObjectEvent {
  /** The id of the product or document. */
  objectId: string;
  /** The queryId of the search that led to the event. */
  queryId?: string;
  /** The 0-based position of the object in the search response. */
  position?: number;
}

/** Collects the behavior events of a page and sends them to Relevan. */
export interface RelevanCollector {
  /** Records a click on a result. */
  click(event: ObjectEvent): void;
  /** Records a view of the page of a product or document. */
  view(event: ObjectEvent): void;
  /** Records an add-to-cart of a product. */
  addToCart(event: CartEvent): void;
  /** Records a purchase: one event per line, each with the order id. */
  purchase(event: PurchaseEvent): void;
  /**
   * Records the consent decision of the shopper. `true` creates a `client_id`
   * that follows the browser across sessions for 13 months. `false` stops all
   * sends, drops the waiting events, and removes the `client_id`. Global
   * Privacy Control stops all sends, whatever this says.
   */
  setConsent(granted: boolean): void;
  /**
   * The ids of the shopper, to save on the cart or order. The server of the
   * customer sends them with the purchase to join it to the session. Empty when
   * the shopper declined or Global Privacy Control is on.
   */
  getIds(): CollectorIds;
  /**
   * Sends one `impression` when half of the element of a result is in the
   * viewport, once per `objectId` and `queryId`. Returns the function that
   * stops watching the element; call it when the element leaves the page.
   */
  observeImpressions(element: Element, event: ImpressionEvent): () => void;
  /** Sends the waiting events now. */
  flush(): void;
  /** Removes the page listeners, the impression observer, and the timer. Waiting events stay stored for the next page. */
  stop(): void;
}

/** The search behind an event: the given one, or the stored one for the object. */
function attributionOf(sessionId: string, indexKey: string, event: ObjectEvent, now: number) {
  if (event.queryId === undefined) {
    return findAttribution(sessionId, indexKey, event.objectId, now);
  }
  const attribution: Attribution = {
    queryId: event.queryId,
    ...(event.position === undefined ? {} : { position: event.position }),
  };
  // A product page in another tab finds the search of this event.
  recordAttributions(sessionId, indexKey, [{ objectId: event.objectId, attribution }], now);
  return attribution;
}

function objectEvent(indexKey: string, actionName: UbiActionName, event: ObjectEvent): UbiEvent {
  const now = Date.now();
  const sessionId = currentSessionId(now, true);
  const attribution = attributionOf(sessionId, indexKey, event, now);
  return {
    action_name: actionName,
    timestamp: new Date(now).toISOString(),
    session_id: sessionId,
    ...(attribution === undefined ? {} : { query_id: attribution.queryId }),
    event_attributes: {
      object: { object_id: event.objectId },
      ...(attribution?.position === undefined
        ? {}
        : { position: { ordinal: attribution.position } }),
      relevan: { event_id: randomId() },
    },
  };
}

/** Ties each result of a search of the index to the search, unless blocked. */
function recordSearch(indexKey: string, response: SearchResponse) {
  if (blocked()) {
    return;
  }
  const now = Date.now();
  const { queryId } = response.searchContext;
  recordAttributions(
    currentSessionId(now, false),
    indexKey,
    response.results.map((hit, position) => ({
      objectId: hit.id,
      attribution: { queryId, position },
    })),
    now,
  );
}

/**
 * Starts collecting behavior events for one index. The collector keeps the
 * session id and the waiting events in `localStorage`, which every tab of the
 * site shares. It sets no cookie and sends no URL.
 */
export function createRelevanCollector(options: RelevanCollectorOptions): RelevanCollector {
  const indexKey = `${options.orgSlug}/${options.indexName}`;
  const consented = createConsentedQueue({
    eventsUrl: `${publicIndexUrl(options)}/events`,
    keyPrefix: `${QUEUE_KEY_PREFIX}${indexKey}:`,
    publishableKey: options.publishableKey,
    fetch: options.fetch ?? (async (input, init) => fetch(input, init)),
  });
  const queue = withExperiment(consented, options.experiment);
  const indexEvent = objectEvent.bind(undefined, indexKey);

  /**
   * Builds and queues the events of one action. Without consent it builds
   * none, so it writes no session id or attribution.
   */
  function record(build: () => UbiEvent | UbiEvent[]) {
    if (blocked()) {
      return;
    }
    for (const event of [build()].flat()) {
      queue.enqueue(event);
    }
  }

  const impressions = createImpressionTracker((event) => {
    record(() => indexEvent("impression", event));
  });

  function onPageHide() {
    queue.flushOnHide();
  }

  function onVisibilityChange() {
    if (document.visibilityState === "hidden") {
      queue.flushOnHide();
    }
  }

  const collector: RelevanCollector = {
    click: (event) => {
      record(() => indexEvent("click", event));
    },
    view: (event) => {
      record(() => indexEvent("view", event));
    },
    addToCart: (event) => {
      record(() => addToCartEvent(indexEvent, event));
    },
    purchase: (event) => {
      record(() => purchaseEvents(indexEvent, event));
    },
    setConsent: (granted) => {
      consented.setConsent(granted);
    },
    getIds: () => consented.getIds(),
    observeImpressions: (element, event) => impressions.observe(element, event),
    flush: () => {
      queue.flush();
    },
    stop: () => {
      queue.cancel();
      impressions.disconnect();
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    },
  };

  registerCollectorInternals(collector, {
    sessionIdForSearch: () => (blocked() ? undefined : currentSessionId(Date.now(), true)),
    recordSearch: (response) => {
      recordSearch(indexKey, response);
    },
    enqueue: (event) => {
      queue.enqueue(event);
    },
  });

  // The session starts at the first page load, before any search.
  if (!blocked()) {
    currentSessionId(Date.now(), false);
  }
  // A server render has no page to leave and no stored events, so the collector does nothing there.
  if (typeof window === "undefined") {
    return collector;
  }
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibilityChange);
  // Events that an earlier page failed to send go out when their retry is due.
  queue.flush();

  return collector;
}
