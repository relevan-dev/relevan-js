// The recent searches of each session, in memory, so a conversion that names
// only its session and its object finds the search that returned the object.
// The messages of the conversation are the durable source: this memory covers
// a framework that gives a tool no tool results, such as Mastra, and a
// conversion that the app reports with no messages.

import type { RelevanSearchOutput } from "./search-output.js";

/** The sessions that the memory keeps, least recent first out. */
const MAX_SESSIONS = 1000;
/** The searches that the memory keeps for one session. */
const MAX_SEARCHES = 20;
/** How long the memory keeps a session after its last search: 30 minutes, as a Relevan session. */
const TTL_MS = 30 * 60 * 1000;

interface Entry {
  expires: number;
  outputs: RelevanSearchOutput[];
}

/** The recent searches of each session. */
export interface SearchMemory {
  remember(sessionId: string, output: RelevanSearchOutput): void;
  /** The searches of the session, oldest first. */
  recall(sessionId: string | undefined): RelevanSearchOutput[];
}

export function createSearchMemory(now: () => number = Date.now): SearchMemory {
  const sessions = new Map<string, Entry>();
  return {
    remember(sessionId, output) {
      const outputs = [...(sessions.get(sessionId)?.outputs ?? []), output].slice(-MAX_SEARCHES);
      sessions.delete(sessionId);
      sessions.set(sessionId, { expires: now() + TTL_MS, outputs });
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
      return entry.outputs;
    },
  };
}
