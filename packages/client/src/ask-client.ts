import type { AskRating, AskTurn } from "./ask-types.js";
import type { RelevanCollector } from "./collector.js";
import type { ClickErrorHandler } from "./search-click.js";

import { type AskClickEvent, createAskTrackClick } from "./ask-clicks.js";
import { applyAskPart, emptyAskTurn, readAskStream } from "./ask-stream.js";
import { collectorInternals } from "./collector-internals.js";
import {
  INTEGRATION_HEADER_VALUE,
  RelevanError,
  type SearchSession,
  errorMessage,
  readStoredSessionId,
  retryAfter,
  writeSessionId,
} from "./search-client.js";
import { type PublicIndexLocation, publicIndexUrl } from "./urls.js";

// The Ask AI routes of an index for a public web page: the answer stream, the
// reader's rating of an answer, and the options of an AI SDK transport. See
// "Ask AI" in the monorepo's docs/public-search-design.md.

/** The path of the answer route under the public routes of an index. */
export const ASK_PATH = "ask";

/**
 * The path of the rating route under the public routes of an index. Browser
 * routes live under `/v1/public`. `FEEDBACK_API_VERSION` of the server client
 * applies only to the private feedback route.
 */
export const ASK_FEEDBACK_PATH = "ask/feedback";

/** How long after an answer the API takes a rating of it: the life of a queryId for public feedback. */
export const ASK_RATING_WINDOW_MS = 30 * 60 * 1000;

/** The options of the Ask AI client and transport. */
export interface RelevanAskOptions extends PublicIndexLocation {
  /** The publishable key of the index, `relevan_pub_...`. It is not a secret. */
  publishableKey: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /** The `X-Relevan-Integration` header, `<name>/<version>`. Defaults to `INTEGRATION_HEADER_VALUE`. */
  integration?: string;
  /** The behavior event collector of the page. The questions then join its session. */
  collector?: RelevanCollector;
  /** The one partition to search, for an index with a partition field. */
  partition?: string;
  /** Gets each click that `trackClick` did not record. Defaults to `console.warn`. See `RelevanSearchClientOptions`. */
  onClickError?: ClickErrorHandler;
}

/** A message of the chat, as the AI SDK sends it. The API reads only the text of the last user message. */
export interface AskMessage {
  id: string;
  role: "user" | "assistant";
  parts: { type: "text"; text: string }[];
}

/** One question. */
export interface AskRequest {
  /** The id of the conversation. Keep it for the follow-up questions. */
  conversationId: string;
  /** The messages of the conversation, the new question last. */
  messages: AskMessage[];
  /** Aborts the answer. */
  signal?: AbortSignal;
  /** Called with the turn after each part of the stream. */
  onUpdate?: (turn: AskTurn) => void;
}

/** A reader's rating of one answer. */
export interface AskRatingEvent {
  /** The `turnId` of the `start` metadata of the answer. */
  turnId: string;
  /** The queryId of the search of the answer: of a citation, a result, or the `X-Request-Id` header. */
  queryId: string;
  rating: AskRating;
}

/** A client for the Ask AI routes of one index. */
export interface RelevanAskClient {
  readonly location: PublicIndexLocation;
  /**
   * Asks a question and reads the streamed answer. Resolves with the whole
   * turn. Rejects with a `RelevanError` when the API answers with an error, and
   * with an `AbortError` when `signal` aborts.
   */
  ask(request: AskRequest): Promise<AskTurn>;
  /** Sends a reader's thumbs up or down on an answer. Resolves true when the API took it. It never rejects. */
  rate(event: AskRatingEvent): Promise<boolean>;
  /**
   * Records a click on a result of an answer, on the feedback route of the
   * index of the result. It never rejects.
   */
  trackClick(event: AskClickEvent): Promise<void>;
}

/** The options of the AI SDK `DefaultChatTransport`, and of the `transport` of the InstantSearch `Chat` widget. */
export interface RelevanAskTransportOptions {
  api: string;
  headers: Record<string, string>;
  credentials: RequestCredentials;
  /** The extra fields of each request: the search session, and the partition. */
  body: () => Record<string, string>;
  /** Keeps the search session that the answer started, so the next search joins it. */
  fetch: typeof fetch;
}

/** Where the Ask AI routes get the search session, and where they keep a new one. */
function askSession(collector: RelevanCollector | undefined) {
  const session: SearchSession | undefined =
    collector === undefined ? undefined : collectorInternals(collector);
  return {
    /** The session id to send, and whether it is the collector's. */
    current(): { sessionId: string | undefined; fromCollector: boolean } {
      const fromCollector = session?.sessionIdForSearch();
      return fromCollector === undefined
        ? { sessionId: readStoredSessionId(), fromCollector: false }
        : { sessionId: fromCollector, fromCollector: true };
    },
    /** Keeps the session id of the answer, as a search does, unless the collector owns the session. */
    keep(
      sent: { sessionId: string | undefined; fromCollector: boolean },
      received: string | undefined,
    ) {
      if (!sent.fromCollector && received !== undefined && received !== sent.sessionId) {
        writeSessionId(received);
      }
    },
  };
}

function headersOf(options: RelevanAskOptions): Record<string, string> {
  return {
    "content-type": "application/json",
    "x-api-key": options.publishableKey,
    "x-relevan-integration": options.integration ?? INTEGRATION_HEADER_VALUE,
  };
}

function fetchOf(options: RelevanAskOptions): typeof fetch {
  return options.fetch ?? (async (input, init) => fetch(input, init));
}

/** Creates a client for the Ask AI routes of one index. It sets no cookie. */
export function createRelevanAskClient(options: RelevanAskOptions): RelevanAskClient {
  const location: PublicIndexLocation = {
    apiBaseUrl: options.apiBaseUrl,
    orgSlug: options.orgSlug,
    indexName: options.indexName,
  };
  const baseUrl = publicIndexUrl(location);
  const doFetch = fetchOf(options);
  const headers = headersOf(options);
  const session = askSession(options.collector);
  const trackClick = createAskTrackClick(
    options,
    options.collector === undefined ? undefined : collectorInternals(options.collector),
  );

  async function ask(request: AskRequest): Promise<AskTurn> {
    const sent = session.current();
    const response = await doFetch(`${baseUrl}/${ASK_PATH}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: request.conversationId,
        messages: request.messages,
        ...(sent.sessionId === undefined ? {} : { sessionId: sent.sessionId }),
        ...(options.partition === undefined ? {} : { partition: options.partition }),
      }),
      credentials: "omit",
      signal: request.signal ?? null,
    });
    if (!response.ok) {
      throw new RelevanError(
        response.status,
        await errorMessage(response, `Relevan Ask AI failed with HTTP ${String(response.status)}`),
        retryAfter(response),
      );
    }
    let turn = emptyAskTurn(response.headers.get("x-request-id") ?? undefined);
    if (response.body === null) {
      return { ...turn, done: true };
    }
    for await (const part of readAskStream(response.body)) {
      const next = applyAskPart(turn, part);
      if (part.type === "start") {
        session.keep(sent, next.metadata.sessionId);
      }
      if (next !== turn) {
        turn = next;
        request.onUpdate?.(turn);
      }
    }
    if (!turn.done) {
      turn = { ...turn, done: true };
      request.onUpdate?.(turn);
    }
    return turn;
  }

  async function rate(event: AskRatingEvent): Promise<boolean> {
    try {
      const response = await doFetch(`${baseUrl}/${ASK_FEEDBACK_PATH}`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          turnId: event.turnId,
          queryId: event.queryId,
          rating: event.rating,
        }),
        credentials: "omit",
        keepalive: true,
      });
      return response.ok;
    } catch {
      // A lost rating must not break the page.
      return false;
    }
  }

  return { location, ask, rate, trackClick };
}

/** Reads the stream copy up to the `start` part, and keeps its session id. */
async function keepStartSession(
  stream: ReadableStream<Uint8Array>,
  keep: (sessionId: string | undefined) => void,
): Promise<void> {
  try {
    for await (const part of readAskStream(stream)) {
      if (part.type === "start") {
        keep(applyAskPart(emptyAskTurn(), part).metadata.sessionId);
        return;
      }
    }
  } catch {
    // The answer itself reads the other copy of the stream.
  }
}

/**
 * The options of an AI SDK transport for the answer route of one index. Pass
 * them to `new DefaultChatTransport(...)` for `useChat`, or as the `transport`
 * of the InstantSearch `Chat` widget. Each request carries the publishable key,
 * the integration label, and the search session of the reader. The session
 * that an answer starts is kept, so the next search of the tab joins it.
 */
export function relevanAskTransport(options: RelevanAskOptions): RelevanAskTransportOptions {
  const doFetch = fetchOf(options);
  const session = askSession(options.collector);
  let sent = session.current();
  return {
    api: `${publicIndexUrl(options)}/${ASK_PATH}`,
    headers: headersOf(options),
    credentials: "omit",
    body: () => {
      sent = session.current();
      return {
        ...(sent.sessionId === undefined ? {} : { sessionId: sent.sessionId }),
        ...(options.partition === undefined ? {} : { partition: options.partition }),
      };
    },
    fetch: async (input, init) => {
      const response = await doFetch(input, init);
      if (!response.ok || response.body === null) {
        return response;
      }
      const request = sent;
      const [answer, copy] = response.body.tee();
      void keepStartSession(copy, (sessionId) => {
        session.keep(request, sessionId);
      });
      return new Response(answer, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    },
  };
}
