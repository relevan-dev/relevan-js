import { readJson, removeKey, removeKeysWithPrefix, writeJson } from "./collector-storage.js";

/** A session ends after this long with no event. */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

const SESSION_KEY = "relevan:collector:session";

/** The prefix of the attribution maps, one for each session and index. */
export const ATTRIBUTION_KEY_PREFIX = "relevan:collector:attribution:";

interface StoredSession {
  id: string;
  lastEventAt: number;
}

function isStoredSession(value: unknown): value is StoredSession {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "lastEventAt" in value &&
    typeof value.lastEventAt === "number"
  );
}

/** A random version 4 UUID. `crypto.randomUUID` exists only on HTTPS pages and localhost. */
export function randomId(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const variant = ((Number.parseInt(hex.charAt(16), 16) % 4) + 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * The id of the current session, shared by every tab of the site. A new session
 * starts when none is stored or the last event is more than 30 minutes old.
 * An `activity` moves the end of the session to 30 minutes after `now`.
 */
export function currentSessionId(now: number, activity: boolean): string {
  const stored = readJson(SESSION_KEY);
  if (isStoredSession(stored) && now - stored.lastEventAt <= SESSION_TIMEOUT_MS) {
    if (activity) {
      writeJson(SESSION_KEY, { id: stored.id, lastEventAt: now });
    }
    return stored.id;
  }
  const session: StoredSession = { id: randomId(), lastEventAt: now };
  writeJson(SESSION_KEY, session);
  removeKeysWithPrefix(ATTRIBUTION_KEY_PREFIX, `${ATTRIBUTION_KEY_PREFIX}${session.id}:`);
  return session.id;
}

/** Removes the stored session id and every attribution map. */
export function forgetSession(): void {
  removeKey(SESSION_KEY);
  removeKeysWithPrefix(ATTRIBUTION_KEY_PREFIX);
}
