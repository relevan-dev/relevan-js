"use client";

import { RelevanError } from "@relevan-dev/client";
import {
  ASK_RATING_WINDOW_MS,
  type AskRating,
  type AskResult,
  type RelevanAskClient,
  emptyAskTurn,
} from "@relevan-dev/client/ask";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  type AskEntry,
  type Conversation,
  conversationKey,
  messagesFor,
  newId,
  queryIdOf,
  readConversation,
  removeConversation,
  writeConversation,
} from "./ask-conversation.js";

export type { AskEntry } from "./ask-conversation.js";

/** The options of `useRelevanAsk`. */
export interface UseRelevanAskOptions {
  /** The client from `createRelevanAskClient`. Create it once, outside the render. */
  client: RelevanAskClient;
  /** Keeps the conversation in `sessionStorage` for this tab. Defaults to true. */
  persist?: boolean;
  /** Called after the reader rates an answer, with whether the API took the rating. */
  onRate?: (entry: AskEntry, rating: AskRating, accepted: boolean) => void;
}

/** The state and actions of `useRelevanAsk`. */
export interface UseRelevanAskResult {
  /** The id of the conversation. A new conversation gets a new id. */
  conversationId: string;
  entries: AskEntry[];
  /** True while an answer streams. */
  isAnswering: boolean;
  /** Asks a question. It does nothing while an answer streams. */
  ask: (question: string) => void;
  /** Stops the answer that streams. */
  stop: () => void;
  /** Starts a new conversation. */
  reset: () => void;
  /** Sends the reader's rating of an answer. */
  rate: (entryId: string, rating: AskRating) => void;
  /** True when the reader can rate the answer: it ended with an answer or with no answer, less than 30 minutes ago. */
  canRate: (entry: AskEntry) => boolean;
  /** Records a click on a result of an answer. */
  trackClick: (result: AskResult) => void;
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The entry after its answer failed or the reader stopped it. */
function failedEntry(entry: AskEntry, error: unknown): AskEntry {
  const turn = { ...entry.turn, done: true };
  return isAbort(error)
    ? { ...entry, turn, stopped: true }
    : { ...entry, turn, errorStatus: error instanceof RelevanError ? error.status : 0 };
}

function canRate(entry: AskEntry): boolean {
  const { turn } = entry;
  return (
    turn.done &&
    entry.errorStatus === undefined &&
    turn.error === undefined &&
    (turn.metadata.outcome === "answered" || turn.metadata.outcome === "no_answer") &&
    turn.metadata.turnId !== undefined &&
    queryIdOf(turn) !== undefined &&
    Date.now() - (entry.endedAt ?? 0) < ASK_RATING_WINDOW_MS
  );
}

interface AnswerInput {
  client: RelevanAskClient;
  conversation: Conversation;
  id: string;
  question: string;
  signal: AbortSignal;
  updateEntry: (id: string, change: (entry: AskEntry) => AskEntry) => void;
  onEnd: () => void;
}

/** Streams the answer of the entry `id` into it. It never rejects. */
async function answer(input: AnswerInput) {
  const { client, conversation, id, question, signal, updateEntry } = input;
  let change: (entry: AskEntry) => AskEntry;
  try {
    const turn = await client.ask({
      conversationId: conversation.conversationId,
      messages: messagesFor(conversation.entries, id, question),
      signal,
      onUpdate: (next) => {
        updateEntry(id, (entry) => ({ ...entry, turn: next }));
      },
    });
    change = (entry) => ({ ...entry, turn });
  } catch (error) {
    change = (entry) => failedEntry(entry, error);
  }
  updateEntry(id, (entry) => ({ ...change(entry), endedAt: Date.now() }));
  input.onEnd();
}

/** The conversation state, kept in `sessionStorage` when `persist` is on. */
function useConversation(key: string, persist: boolean) {
  const [conversation, setConversation] = useState<Conversation>(() => ({
    conversationId: newId(),
    entries: [],
  }));

  // Read in an effect, so a server render and the first client render match.
  useEffect(() => {
    const stored = persist ? readConversation(key) : undefined;
    if (stored !== undefined) {
      // oxlint-disable-next-line react/set-state-in-effect -- the conversation of the tab is read after hydration, so the server render and the first client render match
      setConversation(stored);
    }
  }, [key, persist]);

  useEffect(() => {
    if (persist && conversation.entries.length > 0) {
      writeConversation(key, conversation);
    }
  }, [key, persist, conversation]);

  const updateEntry = useCallback((id: string, change: (entry: AskEntry) => AskEntry) => {
    setConversation((current) => ({
      ...current,
      entries: current.entries.map((entry) => (entry.id === id ? change(entry) : entry)),
    }));
  }, []);

  return { conversation, setConversation, updateEntry };
}

/** The rating action: it shows the rating at once, and sends it. */
function useRate(
  client: RelevanAskClient,
  entries: AskEntry[],
  updateEntry: (id: string, change: (entry: AskEntry) => AskEntry) => void,
  onRate: UseRelevanAskOptions["onRate"],
) {
  const onRateRef = useRef(onRate);
  useEffect(() => {
    onRateRef.current = onRate;
  });
  return useCallback(
    (entryId: string, rating: AskRating) => {
      const entry = entries.find((item) => item.id === entryId);
      const turnId = entry?.turn.metadata.turnId;
      const queryId = entry === undefined ? undefined : queryIdOf(entry.turn);
      if (
        entry === undefined ||
        turnId === undefined ||
        queryId === undefined ||
        entry.rating === rating
      ) {
        return;
      }
      updateEntry(entryId, (item) => ({ ...item, rating }));
      const send = async () => {
        const accepted = await client.rate({ turnId, queryId, rating });
        onRateRef.current?.(entry, rating, accepted);
      };
      void send();
    },
    [client, entries, updateEntry],
  );
}

/**
 * A conversation with Ask AI: the questions, the streamed answers, the
 * reader's ratings, and the clicks on cited pages. It keeps the conversation
 * in `sessionStorage` for the tab, with no cookie.
 */
export function useRelevanAsk({
  client,
  persist = true,
  onRate,
}: UseRelevanAskOptions): UseRelevanAskResult {
  const key = conversationKey(client);
  const { conversation, setConversation, updateEntry } = useConversation(key, persist);
  const [isAnswering, setIsAnswering] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controller.current?.abort(), []);

  const ask = useCallback(
    (question: string) => {
      const text = question.trim();
      if (text === "" || controller.current !== undefined) {
        return;
      }
      const id = newId();
      const abort = new AbortController();
      controller.current = abort;
      setIsAnswering(true);
      setConversation((current) => ({
        ...current,
        entries: [...current.entries, { id, question: text, turn: emptyAskTurn() }],
      }));
      void answer({
        client,
        conversation,
        id,
        question: text,
        signal: abort.signal,
        updateEntry,
        onEnd: () => {
          if (controller.current === abort) {
            controller.current = undefined;
            setIsAnswering(false);
          }
        },
      });
    },
    [client, conversation, setConversation, updateEntry],
  );

  const stop = useCallback(() => {
    controller.current?.abort();
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = undefined;
    setIsAnswering(false);
    setConversation({ conversationId: newId(), entries: [] });
    removeConversation(key);
  }, [key, setConversation]);

  const rate = useRate(client, conversation.entries, updateEntry, onRate);

  const trackClick = useCallback(
    (result: AskResult) => {
      void client.trackClick({
        queryId: result.queryId,
        objectId: result.objectId,
        position: result.position,
        ...(result.indexName === undefined ? {} : { indexName: result.indexName }),
      });
    },
    [client],
  );

  return {
    conversationId: conversation.conversationId,
    entries: conversation.entries,
    isAnswering,
    ask,
    stop,
    reset,
    rate,
    canRate,
    trackClick,
  };
}
