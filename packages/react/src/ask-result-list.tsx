"use client";

import type { AskResult } from "@relevan-dev/client/ask";

import { type MapAskUrl, resultLinkHandlers } from "./ask-links.js";
import { RELEVAN_CLASS_NAMES } from "./theme.js";

/** The props of `<AskResultList>`. */
export interface AskResultListProps {
  results: AskResult[];
  className: string;
  heading: string;
  onResultClick: (result: AskResult) => void;
  mapUrl: MapAskUrl;
}

/** A numbered list of the pages of results, each a link that sends click feedback. A result with no URL is left out. */
export function AskResultList({
  results,
  className,
  heading,
  onResultClick,
  mapUrl,
}: AskResultListProps) {
  const linked = results.filter((result) => result.url !== null);
  if (linked.length === 0) {
    return null;
  }
  return (
    <nav className={className} aria-label={heading}>
      <p className={RELEVAN_CLASS_NAMES.askListHeading}>{heading}</p>
      <ol>
        {linked.map((result) => (
          <li key={`${result.queryId}:${result.objectId}`} value={result.ref}>
            <a
              href={result.url === null ? undefined : mapUrl(result.url)}
              {...resultLinkHandlers(result, onResultClick)}
            >
              {result.title === "" ? result.url : result.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
