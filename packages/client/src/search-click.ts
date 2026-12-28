import type { ClickEvent } from "./types.js";

/** Gets a click that `trackClick` did not record, and the click. */
export type ClickErrorHandler = (error: Error, event: ClickEvent) => void;

/** What `createTrackClick` needs from the search client. */
export interface ClickSender {
  /** The URL of the feedback route of the index. */
  url: string;
  headers: Record<string, string>;
  doFetch: typeof fetch;
  /** The session id of the click, if any. */
  sessionId: () => string | undefined;
  /** The error of a response that is not ok. */
  errorFor: (response: Response) => Promise<Error>;
  /** Defaults to `console.warn`. */
  onClickError: ClickErrorHandler | undefined;
}

/** Why the API would refuse a click, or undefined for a click to send. */
function invalidClick(event: ClickEvent): string | undefined {
  if (typeof event.queryId !== "string" || event.queryId === "") {
    return "it has no queryId";
  }
  if (!Number.isInteger(event.position) || event.position < 0) {
    return `position must be a 0-based integer, got ${String(event.position)}`;
  }
  return undefined;
}

function warnClickError(error: Error): void {
  console.warn(error.message);
}

/** The `trackClick` of a search client. It never rejects, and reports each click that it did not record. */
export function createTrackClick(sender: ClickSender): (event: ClickEvent) => Promise<void> {
  function report(error: unknown, event: ClickEvent) {
    const reason = error instanceof Error ? error : new Error(String(error));
    try {
      (sender.onClickError ?? warnClickError)(reason, event);
    } catch {
      // A failing handler must not make trackClick reject.
    }
  }

  return async (event) => {
    const invalid = invalidClick(event);
    if (invalid !== undefined) {
      report(new Error(`Relevan click was not sent: ${invalid}`), event);
      return;
    }
    const sessionId = sender.sessionId();
    const body = {
      actionName: "click",
      queryId: event.queryId,
      objectId: event.objectId,
      position: event.position,
      ...(sessionId === undefined ? {} : { sessionId }),
    };
    try {
      // sendBeacon cannot set the x-api-key header, so a keepalive fetch outlives the page instead.
      const response = await sender.doFetch(sender.url, {
        method: "POST",
        headers: sender.headers,
        body: JSON.stringify(body),
        credentials: "omit",
        keepalive: true,
      });
      if (!response.ok) {
        report(await sender.errorFor(response), event);
      }
    } catch (error) {
      // A lost click must not break the page.
      report(error, event);
    }
  };
}
