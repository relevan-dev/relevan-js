/**
 * The shapes of the Ask AI routes of an index. They mirror `AskTurnMetadata`
 * and `AskResult` in `apps/api/src/lib/ask/answer-turn.ts`, and
 * `askRatingRequestSchema` in `apps/api/src/routes/public/public-ask-feedback.ts`.
 */

/**
 * `answered`: the answer cites at least one result. `no_answer`: it cites
 * none, and the stream holds the top results. `results_only`: the answer
 * stopped or did not start, and the stream holds only the results.
 */
export type AskOutcome = "answered" | "no_answer" | "results_only";

/**
 * Why a turn is `results_only`. `model_credentials`: the provider refused or
 * throttled the site's model key. `model_error`: another provider error.
 * `no_model`: the site has no usable model connection. `daily_answer_cap`: the
 * index used its answers for the day. `turn_cap`: the conversation used its
 * turns. `client_closed`: the client went away. The API can add a reason, so
 * `AskTurnMetadata.closeReason` is any string.
 */
export type AskCloseReason =
  | "model_credentials"
  | "model_error"
  | "no_model"
  | "daily_answer_cap"
  | "turn_cap"
  | "client_closed";

/** A result of a turn: a cited result, or one of the top results of a turn with no answer. */
export interface AskResult {
  /** The short id of the result in the answer: the `n` of a `[n]` marker. */
  ref: number;
  objectId: string;
  /** The queryId of the search that returned the result. It is opaque. */
  queryId: string;
  /** The 0-based position of the result in its search. */
  position: number;
  /** The URL of the page, an absolute http or https URL, or null. */
  url: string | null;
  title: string;
  /**
   * The index of the search that returned the result. An answer can search
   * the other indexes that the Ask AI setting of its index lists. Click
   * feedback on the result goes to this index. An older API leaves it out.
   */
  indexName?: string;
  /** The label of the index of the result in the answer, such as "Docs". */
  source?: string;
}

/** The message metadata of a turn: the `start` part sends the ids, the `finish` part the outcome. */
export interface AskTurnMetadata {
  conversationId?: string;
  turnId?: string;
  /** The search session of the turn. The next turn and the next search send it back. */
  sessionId?: string;
  outcome?: AskOutcome;
  /** An `AskCloseReason`, or a reason that a newer API added. */
  closeReason?: string;
}

/** What the reader saw of one turn so far. */
export interface AskTurn {
  /** The answer Markdown. It is untrusted text: render it with no raw HTML. */
  text: string;
  /** The results that the answer cites, in the order of their first citation. */
  citations: AskResult[];
  /** The top results, sent when the answer cites none or did not start. */
  results: AskResult[];
  metadata: AskTurnMetadata;
  /** The queryId of the search of the turn, from the `X-Request-Id` header. */
  requestId?: string;
  /** The text of an `error` part of the stream. */
  error?: string;
  /** True after the `finish` part, an `error` part, or the end of the stream. */
  done: boolean;
}

/** A reader's thumbs up or down on one answer. */
export type AskRating = "up" | "down";
