"use client";

import type { SearchHit, SearchResponse } from "@relevan-dev/client";
import type { ReactNode } from "react";

import { fieldText, hitTitle } from "./hit-fields.js";
import { type LinkComponent, ResultLink } from "./result-link.js";

/** The props of `<SearchResults>`. A server component can pass each one except the functions. */
export interface SearchResultsProps {
  /** The response of `search()` or of the route. */
  response: Pick<SearchResponse, "results" | "searchContext">;
  /** The document field of the link of each result. Defaults to `url`. */
  hrefField?: string;
  /** The document field of the title. Defaults to `title`. The id shows when it is empty. */
  titleField?: string;
  /** The document field of a line of text under the title. */
  snippetField?: string;
  /** The index, when the route serves more than one. */
  index?: string;
  /** The link component, in a client component. Defaults to `Link` of `next/link`. */
  linkComponent?: LinkComponent;
  /** What shows when there are no results. */
  empty?: ReactNode;
  className?: string;
  /** Renders the inside of a result link, in a client component. */
  renderHit?: (hit: SearchHit, position: number) => ReactNode;
}

/**
 * A list of search results whose links report each click to Relevan, with the
 * queryId of the response and the position of the result. The page writes no
 * feedback code.
 */
export function SearchResults(props: SearchResultsProps) {
  const { response, hrefField = "url", titleField = "title", snippetField } = props;
  const { queryId, sessionId } = response.searchContext;
  if (response.results.length === 0) {
    return props.empty === undefined ? null : (
      <div className="relevan-results-empty">{props.empty}</div>
    );
  }
  return (
    <ol className={props.className ?? "relevan-results"}>
      {response.results.map((hit, position) => {
        const snippet = fieldText(hit, snippetField);
        return (
          <li key={hit.id} className="relevan-result">
            <ResultLink
              href={fieldText(hit, hrefField) ?? "#"}
              queryId={queryId}
              objectId={hit.id}
              position={position}
              {...(sessionId ? { sessionId } : {})}
              {...(props.index === undefined ? {} : { index: props.index })}
              {...(props.linkComponent === undefined ? {} : { linkComponent: props.linkComponent })}
            >
              {props.renderHit?.(hit, position) ?? hitTitle(hit, titleField)}
            </ResultLink>
            {snippet === undefined ? null : <p className="relevan-result-snippet">{snippet}</p>}
          </li>
        );
      })}
    </ol>
  );
}
