import { VERSION } from "./version.js";

/** The value of the `X-Relevan-Integration` header of every request from this package. */
export const INTEGRATION_HEADER_VALUE = `langchain-js/${VERSION}`;

/** The prefix of the warnings that this package logs. */
export const LOG_PREFIX = "@relevan-dev/langchain:";

/** The longest session id that the API takes. */
const MAX_SESSION_ID_LENGTH = 200;

/** The search and the session that feedback is about. */
export interface FeedbackContext {
  /**
   * The session of the reader, such as the chat id. Every search and feedback
   * event carries it. Defaults to the `thread_id` of the LangGraph config.
   */
  sessionId?: string;
  /** A stable id of the logged-in user. Relevan stores only its hash. */
  customerId?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The session of a run: the one given, else the `thread_id` of its config when the API takes it. */
export function sessionOf(
  sessionId: string | undefined,
  config: { configurable?: Record<string, unknown> } | undefined,
): string | undefined {
  if (sessionId !== undefined) {
    return sessionId;
  }
  const threadId = config?.configurable?.["thread_id"];
  return typeof threadId === "string" &&
    threadId.length > 0 &&
    threadId.length <= MAX_SESSION_ID_LENGTH
    ? threadId
    : undefined;
}

/** The session and customer fields of a context, without undefined values. */
export function contextFields(context: FeedbackContext): FeedbackContext {
  return {
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
  };
}

export function warn(action: string, error: unknown): void {
  console.warn(`${LOG_PREFIX} the ${action} was not reported:`, error);
}
