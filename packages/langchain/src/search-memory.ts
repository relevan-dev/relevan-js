// The recent searches of each session, in memory, so a click or a conversion
// that names only its session and its object finds the search that returned
// the object. The Documents or messages that the app passes are the durable
// source; this memory covers an app that keeps neither.

import type { SearchReference } from "./documents.js";

/** The sessions that the memory keeps, least recent first out. */
const MAX_SESSIONS = 1000;
/** The results that the memory keeps for one session. */
const MAX_RESULTS = 500;
/** How long the memory keeps a session after its last search: 30 minutes, as a Relevan session. */
const TTL_MS = 30 * 60 * 1000;

interface Entry {
  expires: number;
  references: SearchReference[];
}

/** The recent searches of each session. */
export interface SearchMemory {
  remember(sessionId: string, references: readonly SearchReference[]): void;
  /** The results of the session, oldest search first. */
  recall(sessionId: string | undefined): SearchReference[];
}

export function createSearchMemory(now: () => number = Date.now): SearchMemory {
  const sessions = new Map<string, Entry>();
  return {
    remember(sessionId, references) {
      const kept = [...(sessions.get(sessionId)?.references ?? []), ...references].slice(
        -MAX_RESULTS,
      );
      sessions.delete(sessionId);
      sessions.set(sessionId, { expires: now() + TTL_MS, references: kept });
      for (const oldest of sessions.keys()) {
        if (sessions.size <= MAX_SESSIONS) {
          break;
        }
        sessions.delete(oldest);
      }
    },
    recall(sessionId) {
      if (sessionId === undefined) {
        return [];
      }
      const entry = sessions.get(sessionId);
      if (entry === undefined || entry.expires <= now()) {
        sessions.delete(sessionId);
        return [];
      }
      return entry.references;
    },
  };
}
