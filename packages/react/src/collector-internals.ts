import type { SearchResponse } from "./types.js";

/** The actions that the events route accepts. */
export type UbiActionName = "click" | "view" | "impression" | "add_to_cart" | "purchase";

/** A behavior event in UBI 1.3 fields, as the events route takes it. */
export interface UbiEvent {
  action_name: UbiActionName;
  timestamp: string;
  session_id: string;
  query_id?: string;
  event_attributes: {
    object: { object_id: string };
    position?: { ordinal: number };
    relevan: { event_id: string; [field: string]: unknown };
    [attribute: string]: unknown;
  };
  [field: string]: unknown;
}

/**
 * The parts of a collector that the rest of this package uses: the client, and
 * the actions that build on `enqueue`. They are not part of the public interface.
 */
export interface CollectorInternals {
  /**
   * The id of the current session. A search counts as activity and keeps the
   * session open. `undefined` without consent: the client then keeps the
   * session id of the API, as it does with no collector.
   */
  sessionIdForSearch(): string | undefined;
  /** Ties each result of a search to its `queryId` and position, for attribution. */
  recordSearch(response: SearchResponse): void;
  /** Queues one event for the next send. */
  enqueue(event: UbiEvent): void;
}

const internals = new WeakMap<object, CollectorInternals>();

/** Links a collector to its internals. */
export function registerCollectorInternals(collector: object, parts: CollectorInternals): void {
  internals.set(collector, parts);
}

/** The internals of a collector made by `createRelevanCollector`. */
export function collectorInternals(collector: object): CollectorInternals | undefined {
  return internals.get(collector);
}
