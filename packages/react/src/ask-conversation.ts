import type { AskMessage, AskRating, AskTurn, RelevanAskClient } from "@relevan-dev/client/ask";

// The conversation of `useRelevanAsk`: its entries, the messages that the API
// reads, and the copy in `sessionStorage` that keeps it for the tab.

/** One question of the conversation and its answer. */
export interface AskEntry {
  id: string;
  question: string;
  turn: AskTurn;
  /** The HTTP status of a failed request, or 0 for a network or stream error. */
  errorStatus?: number;
  /** True when the reader stopped the answer. */
  stopped?: boolean;
  /** The reader's rating of the answer. */
  rating?: AskRating;
  /** When the answer ended, in ms since the epoch. A rating is taken for 30 minutes after it. */
  endedAt?: number;
}

export interface Conversation {
  conversationId: string;
  entries: AskEntry[];
}

/** The most entries that the tab keeps. The API answers at most 20 turns of a conversation. */
const MAX_STORED_ENTRIES = 20;

/** The `sessionStorage` key of the conversation of the index of a client. */
export function conversationKey(client: RelevanAskClient): string {
  const { apiBaseUrl, orgSlug, indexName } = client.location;
  return `relevan:ask:${apiBaseUrl}|${orgSlug}/${indexName}`;
}

function isConversation(value: unknown): value is Conversation {
  return (
    typeof value === "object" &&
    value !== null &&
    "conversationId" in value &&
    typeof value.conversationId === "string" &&
    "entries" in value &&
    Array.isArray(value.entries)
  );
}

/** The conversation that the tab kept, if any. */
export function readConversation(key: string): Conversation | undefined {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!isConversation(stored)) {
      return undefined;
    }
    // An answer that streamed when the page closed stays as far as it got.
    const entries = stored.entries.map((entry) =>
      entry.turn.done ? entry : { ...entry, turn: { ...entry.turn, done: true }, stopped: true },
    );
    return { conversationId: stored.conversationId, entries };
  } catch {
    return undefined;
  }
}

/** Keeps the conversation for the tab. */
export function writeConversation(key: string, conversation: Conversation): void {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...conversation, entries: conversation.entries.slice(-MAX_STORED_ENTRIES) }),
    );
  } catch {
    // The conversation is kept only for this page when storage is full or blocked.
  }
}

/** Forgets the conversation of the tab. */
export function removeConversation(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Storage is blocked: nothing was kept.
  }
}

/** A random id. `crypto.randomUUID` exists only in a secure context, so a page on plain http gets random hex. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** The messages of the conversation for the API, the new question last. */
export function messagesFor(entries: AskEntry[], id: string, question: string): AskMessage[] {
  const earlier = entries.flatMap((entry): AskMessage[] => [
    { id: `${entry.id}:q`, role: "user", parts: [{ type: "text", text: entry.question }] },
    { id: `${entry.id}:a`, role: "assistant", parts: [{ type: "text", text: entry.turn.text }] },
  ]);
  return [...earlier, { id: `${id}:q`, role: "user", parts: [{ type: "text", text: question }] }];
}

/** The queryId of the search of a turn: of a citation, of a result, or of the `X-Request-Id` header. */
export function queryIdOf(turn: AskTurn): string | undefined {
  return turn.citations[0]?.queryId ?? turn.results[0]?.queryId ?? turn.requestId;
}
