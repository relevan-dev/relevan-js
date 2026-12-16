"use client";

import type { SearchHit } from "@relevan-dev/client";
import type { ReactNode } from "react";

import { fieldText, hitTitle } from "./hit-fields.js";
import { type LinkComponent, ResultLink } from "./result-link.js";

/** The props of the dropdown of \`<SearchBox>\`. */
export interface SuggestionListProps {
  id: string;
  optionId: (position: number) => string;
  hits: SearchHit[];
  queryId: string | undefined;
  active: number;
  hrefField: string;
  titleField: string;
  index?: string;
  linkComponent?: LinkComponent;
  renderHit?: (hit: SearchHit) => ReactNode;
  onPick: () => void;
}

/** The dropdown of \`<SearchBox>\`. Each suggestion is a link that reports its click. */
export function SuggestionList(props: SuggestionListProps) {
  const { queryId } = props;
  return (
    <ul id={props.id} role="listbox" hidden={props.hits.length === 0}>
      {queryId === undefined
        ? null
        : props.hits.map((hit, position) => (
            <li
              key={hit.id}
              id={props.optionId(position)}
              role="option"
              aria-selected={position === props.active}
            >
              <ResultLink
                href={fieldText(hit, props.hrefField) ?? "#"}
                queryId={queryId}
                objectId={hit.id}
                position={position}
                tabIndex={-1}
                {...(props.index === undefined ? {} : { index: props.index })}
                {...(props.linkComponent === undefined
                  ? {}
                  : { linkComponent: props.linkComponent })}
                onClick={props.onPick}
              >
                {props.renderHit?.(hit) ?? hitTitle(hit, props.titleField)}
              </ResultLink>
            </li>
          ))}
    </ul>
  );
}
