import type { UbiEvent } from "./collector-internals.js";

import { keysWithPrefix, readJson, removeKey, writeJson } from "./collector-storage.js";
import { VERSION } from "./version.js";

/** Events wait this long for more events before the queue sends them. */
const FLUSH_DELAY_MS = 5000;

/** The queue sends at once when this many events are due. */
const FLUSH_AT_EVENTS = 20;

/** The most events in one request, as the events route allows. */
const MAX_BATCH = 50;

/** The events route rejects an event older than this, so the queue drops it. */
const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000;

/** The wait before the first retry of a failed send. Each retry doubles it. */
const FIRST_RETRY_DELAY_MS = 30 * 1000;

/** The longest wait between two retries. */
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;

/** The prefix of the `localStorage` keys of every queue, one for each index. */
export const QUEUE_KEY_PREFIX = "relevan:collector:queue:";

/** Where and how the queue sends. */
export interface EventQueueOptions {
  /** The URL of the events route. */
  eventsUrl: string;
  /**
   * The prefix of the `localStorage` keys of the queue. Each event has its own
   * key, the prefix and its event id, so tabs that write at once lose none.
   */
  keyPrefix: string;
  publishableKey: string;
  fetch: typeof fetch;
  /**
   * Whether the queue may send now. It is checked at each send, and the timer
   * of the queue sends too, so a decline in another tab stops it.
   */
  canSend: () => boolean;
}

/** A queue of behavior events, stored in `localStorage` and sent in batches. */
export interface EventQueue {
  /** Adds one event. The queue sends at 20 due events, or 5 seconds later. */
  enqueue(event: UbiEvent): void;
  /**
   * Sends every due event now, by `fetch`. A batch stays stored until the
   * server accepts it, and a 429, 5xx, or network error sends it again later.
   */
  flush(): void;
  /**
   * Sends every due event as the page hides, by `sendBeacon`. A page that is
   * leaving cannot read an answer, so a batch that `sendBeacon` takes is
   * removed. When `sendBeacon` refuses, it sends by `fetch`, as `flush` does.
   */
  flushOnHide(): void;
  /** Cancels the pending send. The events stay stored. */
  cancel(): void;
  /** Cancels the pending send and removes every stored event. */
  clear(): void;
}

/** A stored event. A failed send sets the time of its next try. */
interface QueuedEvent {
  event: UbiEvent;
  /** When the event was queued, and its place among the events of that millisecond in this page. */
  queuedAt?: number;
  sequence?: number;
  attempts?: number;
  retryAt?: number;
}

function isQueuedEvent(value: unknown): value is QueuedEvent {
  if (typeof value !== "object" || value === null || !("event" in value)) {
    return false;
  }
  const { event } = value;
  if (typeof event !== "object" || event === null) {
    return false;
  }
  if (!("timestamp" in event) || typeof event.timestamp !== "string") {
    return false;
  }
  const attributes = "event_attributes" in event ? event.event_attributes : undefined;
  const relevan =
    typeof attributes === "object" && attributes !== null && "relevan" in attributes
      ? attributes.relevan
      : undefined;
  return (
    typeof relevan === "object" &&
    relevan !== null &&
    "event_id" in relevan &&
    typeof relevan.event_id === "string"
  );
}

function eventIdOf(entry: QueuedEvent): string {
  return entry.event.event_attributes.relevan.event_id;
}

function isDue(entry: QueuedEvent, now: number): boolean {
  return (entry.retryAt ?? 0) <= now;
}

function retryDelay(attempts: number): number {
  return Math.min(FIRST_RETRY_DELAY_MS * 2 ** (attempts - 1), MAX_RETRY_DELAY_MS);
}

function beacon(url: string, body: string): boolean {
  try {
    return typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, body);
  } catch {
    return false;
  }
}

/** Orders the events that this page queues in the same millisecond. */
let nextSequence = 0;

/** Earlier queued first. */
function byQueueOrder(left: QueuedEvent, right: QueuedEvent): number {
  return (
    (left.queuedAt ?? 0) - (right.queuedAt ?? 0) || (left.sequence ?? 0) - (right.sequence ?? 0)
  );
}

/** A status that a later try can fix. Any other answer ends the batch. */
function isRetryable(status: number): boolean {
  return status === 429 || status >= 500;
}

/** The stored events of one queue, oldest first. Removes the invalid and the expired ones. */
function read(keyPrefix: string, now: number): QueuedEvent[] {
  const entries: QueuedEvent[] = [];
  for (const key of keysWithPrefix(keyPrefix)) {
    const entry = readJson(key);
    if (isQueuedEvent(entry) && now - Date.parse(entry.event.timestamp) <= MAX_EVENT_AGE_MS) {
      entries.push(entry);
    } else {
      removeKey(key);
    }
  }
  return entries.sort(byQueueOrder);
}

/**
 * Posts one batch by a keepalive `fetch`, as JSON with the key in the
 * `x-api-key` header. True unless the answer or a network error says to try
 * again later.
 */
async function accepted(options: EventQueueOptions, batch: QueuedEvent[]): Promise<boolean> {
  try {
    const response = await options.fetch(options.eventsUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": options.publishableKey,
        "x-relevan-integration": `@relevan/react/${VERSION}`,
      },
      body: JSON.stringify({ events: batch.map((entry) => entry.event) }),
      credentials: "omit",
      keepalive: true,
    });
    return !isRetryable(response.status);
  } catch {
    return false;
  }
}

/**
 * Creates the queue. Every tab of the site shares the stored queue, and the
 * tab that sends first sends the events of all tabs. A send while the page is
 * open uses `fetch`, so a 429 or 5xx keeps the batch for a retry. A send as
 * the page hides uses `sendBeacon`: its string body posts `text/plain` with the
 * key in it, with no CORS preflight.
 */
export function createEventQueue(options: EventQueueOptions): EventQueue {
  const { eventsUrl, keyPrefix, publishableKey } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function store(entry: QueuedEvent) {
    writeJson(`${keyPrefix}${eventIdOf(entry)}`, entry);
  }

  function remove(batch: QueuedEvent[]) {
    for (const entry of batch) {
      removeKey(`${keyPrefix}${eventIdOf(entry)}`);
    }
  }

  async function sendWithFetch(batch: QueuedEvent[]) {
    if (await accepted(options, batch)) {
      remove(batch);
    }
  }

  function cancel() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function send(viaBeacon: boolean) {
    cancel();
    if (!options.canSend()) {
      return;
    }
    const now = Date.now();
    const due = read(keyPrefix, now).filter((entry) => isDue(entry, now));
    for (let start = 0; start < due.length; start += MAX_BATCH) {
      const batch = due.slice(start, start + MAX_BATCH);
      const events = batch.map((entry) => entry.event);
      if (viaBeacon && beacon(eventsUrl, JSON.stringify({ api_key: publishableKey, events }))) {
        remove(batch);
        continue;
      }
      // The batch stays stored, due for a retry, until the fetch answers. A
      // page that closes first leaves it to the next page.
      for (const entry of batch) {
        entry.attempts = (entry.attempts ?? 0) + 1;
        entry.retryAt = now + retryDelay(entry.attempts);
        store(entry);
      }
      void sendWithFetch(batch);
    }
  }

  function flush() {
    send(false);
  }

  function enqueue(event: UbiEvent) {
    const now = Date.now();
    store({ event, queuedAt: now, sequence: nextSequence });
    nextSequence += 1;
    if (read(keyPrefix, now).filter((entry) => isDue(entry, now)).length >= FLUSH_AT_EVENTS) {
      flush();
      return;
    }
    timer ??= setTimeout(flush, FLUSH_DELAY_MS);
  }

  function clear() {
    cancel();
    for (const key of keysWithPrefix(keyPrefix)) {
      removeKey(key);
    }
  }

  return {
    enqueue,
    flush,
    flushOnHide: () => {
      send(true);
    },
    cancel,
    clear,
  };
}
