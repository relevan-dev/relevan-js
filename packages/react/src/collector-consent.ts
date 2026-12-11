// The consent of the shopper. Without a decision, the collector sends events
// with the session id only. `setConsent(true)` creates a `client_id` that follows
// the browser across sessions for 13 months. `setConsent(false)` and Global
// Privacy Control stop all sends and remove the `client_id`.

import {
  type EventQueue,
  type EventQueueOptions,
  QUEUE_KEY_PREFIX,
  createEventQueue,
} from "./collector-queue.js";
import { currentSessionId, forgetSession, randomId } from "./collector-session.js";
import { readJson, removeKey, removeKeysWithPrefix, writeJson } from "./collector-storage.js";

/** The stored `client_id`. Its presence records the consent of the shopper. */
const CLIENT_KEY = "relevan:collector:client"; // pragma: allowlist secret

/** Set when the shopper declines. It holds no id. */
const DECLINED_KEY = "relevan:collector:declined";

/** A `client_id` lasts this many months from its creation. */
const CLIENT_ID_MONTHS = 13;

/** The ids of the shopper, as the events route names them. */
export interface CollectorIds {
  /** One browser across sessions. Only after `setConsent(true)`. */
  client_id?: string;
  /** The current session. Absent when the shopper declined or Global Privacy Control is on. */
  session_id?: string;
}

interface StoredClient {
  id: string;
  createdAt: number;
}

function isStoredClient(value: unknown): value is StoredClient {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "createdAt" in value &&
    typeof value.createdAt === "number"
  );
}

function globalPrivacyControl(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "globalPrivacyControl" in navigator &&
    navigator.globalPrivacyControl === true
  );
}

/**
 * Whether the shopper declined or turned on Global Privacy Control, or the code
 * runs in a server render, which has no shopper. The collector then stores
 * nothing and sends nothing.
 */
export function blocked(): boolean {
  return typeof window === "undefined" || globalPrivacyControl() || readJson(DECLINED_KEY) === true;
}

function expiresAt(createdAt: number): number {
  const expiry = new Date(createdAt);
  expiry.setUTCMonth(expiry.getUTCMonth() + CLIENT_ID_MONTHS);
  return expiry.getTime();
}

function newClient(now: number): string {
  const client: StoredClient = { id: randomId(), createdAt: now };
  writeJson(CLIENT_KEY, client);
  return client.id;
}

/**
 * The `client_id` of the browser, or `undefined` without consent. An expired
 * one is replaced. A block removes it.
 */
function currentClientId(now: number): string | undefined {
  if (blocked()) {
    removeKey(CLIENT_KEY);
    return undefined;
  }
  const stored = readJson(CLIENT_KEY);
  if (!isStoredClient(stored)) {
    return undefined;
  }
  return now < expiresAt(stored.createdAt) ? stored.id : newClient(now);
}

/** The consent part of a collector, around its event queue. */
export interface ConsentedQueue extends EventQueue {
  setConsent(granted: boolean): void;
  getIds(): CollectorIds;
}

/**
 * The event queue of a collector, gated by consent. While blocked, it keeps no
 * event and sends none. With consent, each event carries the `client_id`.
 */
export function createConsentedQueue(options: Omit<EventQueueOptions, "canSend">): ConsentedQueue {
  const queue = createEventQueue({ ...options, canSend: () => !blocked() });

  /**
   * Removes every id and event that the collector keeps. The consent covers the
   * whole site, so this removes the waiting events of every index.
   */
  function forget() {
    removeKey(CLIENT_KEY);
    forgetSession();
    queue.clear();
    removeKeysWithPrefix(QUEUE_KEY_PREFIX);
  }

  // Global Privacy Control removes the ids and events that an earlier page kept.
  if (blocked()) {
    forget();
  }

  return {
    enqueue: (event) => {
      if (blocked()) {
        return;
      }
      const clientId = currentClientId(Date.now());
      queue.enqueue(clientId === undefined ? event : { ...event, client_id: clientId });
    },
    flush: () => {
      queue.flush();
    },
    flushOnHide: () => {
      queue.flushOnHide();
    },
    cancel: () => {
      queue.cancel();
    },
    clear: () => {
      queue.clear();
    },
    setConsent: (granted) => {
      const now = Date.now();
      if (granted) {
        removeKey(DECLINED_KEY);
        if (currentClientId(now) === undefined && !blocked()) {
          newClient(now);
        }
        return;
      }
      writeJson(DECLINED_KEY, true);
      forget();
    },
    getIds: () => {
      const now = Date.now();
      if (blocked()) {
        return {};
      }
      const clientId = currentClientId(now);
      return {
        ...(clientId === undefined ? {} : { client_id: clientId }),
        session_id: currentSessionId(now, false),
      };
    },
  };
}
