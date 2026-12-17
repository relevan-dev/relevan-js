import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of every request from this package. */
export const INTEGRATION_HEADER_VALUE = `ai/${VERSION}`;

/** The prefix of the warnings that this package logs. */
export const LOG_PREFIX = "@relevan-dev/ai:";

/** The search and the session that feedback is about, kept for each request. */
export interface FeedbackContext {
  /** The session of the reader, such as the chat id. Every search and feedback event carries it. */
  sessionId?: string;
  /** A stable id of the logged-in user. Relevan stores only its hash. */
  customerId?: string;
}
