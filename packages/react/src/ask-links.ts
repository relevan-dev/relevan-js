import type { AskResult, AskTurn } from "@relevan-dev/client/ask";

// Which links of an answer `<AskAi>` renders as links, and the click
// feedback of a link to a result.

/** The results of a turn by short id and by page, and the origins that a link of the answer can point to. */
export interface AnswerLinks {
  byRef: Map<number, AskResult>;
  byPage: Map<string, AskResult>;
  origins: Set<string>;
}

/** Gives the `href` of a link to a page, from the absolute URL of the page. */
export type MapAskUrl = (url: string) => string;

/** The `href` of each link when the page passes no `mapUrl`: the URL as it is. */
export function keepUrl(url: string): string {
  return url;
}

/** The URL when it is an absolute http or https URL. */
export function httpUrl(url: string): URL | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** The URL without its fragment and its closing slash, so two URLs of one page match. */
export function pageKey(url: URL): string {
  const copy = new URL(url.href);
  copy.hash = "";
  return copy.href.replace(/\/$/, "");
}

/**
 * The links of a turn. A link of the answer can point to a result's page, or
 * to the origin of a result or of the page that shows the panel.
 */
export function answerLinks(turn: AskTurn): AnswerLinks {
  const byRef = new Map<number, AskResult>();
  const byPage = new Map<string, AskResult>();
  const origins = new Set<string>();
  if (typeof window !== "undefined") {
    origins.add(window.location.origin);
  }
  for (const result of [...turn.results, ...turn.citations]) {
    byRef.set(result.ref, result);
    const url = result.url === null ? undefined : httpUrl(result.url);
    if (url !== undefined) {
      byPage.set(pageKey(url), result);
      origins.add(url.origin);
    }
  }
  return { byRef, byPage, origins };
}

/** The handlers of a link to a result, which send click feedback on a click and a middle click. */
export function resultLinkHandlers(result: AskResult, onResultClick: (result: AskResult) => void) {
  return {
    onClick: () => {
      onResultClick(result);
    },
    onAuxClick: (event: { button: number }) => {
      if (event.button === 1) {
        onResultClick(result);
      }
    },
  };
}
