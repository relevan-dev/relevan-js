"use client";

import type { SearchHit } from "@relevan-dev/client";

import { type KeyboardEvent, type ReactNode, useId, useState } from "react";

import type { LinkComponent } from "./result-link.js";

import { fieldText } from "./hit-fields.js";
import { SuggestionList } from "./suggestion-list.js";
import { useRelevanSearch } from "./use-relevan-search.js";

/** The props of `<SearchBox>`. A server component can pass each one except the functions. */
export interface SearchBoxProps {
  /** The index, when the route serves more than one. */
  index?: string;
  /** The number of suggestions. Defaults to 5. */
  size?: number;
  /** The search mode of the suggestions. Defaults to `autocomplete`. */
  mode?: "search" | "autocomplete";
  /** The document field of the link of each suggestion. Defaults to `url`. */
  hrefField?: string;
  /** The document field of the title. Defaults to `title`. */
  titleField?: string;
  /** Where Enter with no picked suggestion goes, as `{searchPath}?q={query}`, such as `/search`. */
  searchPath?: string;
  placeholder?: string;
  /** The accessible name of the input. Defaults to the placeholder. */
  label?: string;
  className?: string;
  /** The link component, in a client component. Defaults to `Link` of `next/link`. */
  linkComponent?: LinkComponent;
  /** Renders a suggestion, in a client component. */
  renderHit?: (hit: SearchHit) => ReactNode;
  /** Runs when the reader picks a suggestion with Enter, after the click is reported. Defaults to opening its link. */
  onSelect?: (hit: SearchHit, position: number) => void;
  /** Runs on Enter with no picked suggestion. Defaults to going to `searchPath`. */
  onSubmit?: (query: string) => void;
}

/** No suggestions, as one array, so the list does not render again for a new empty array. */
const NO_HITS: SearchHit[] = [];

function go(href: string) {
  window.location.assign(href);
}

/**
 * A search box with a dropdown of suggestions as the reader types. The search
 * runs on the server. Picking a suggestion, by a click or by Enter, reports the
 * click to Relevan with its queryId and position.
 */
export function SearchBox(props: SearchBoxProps) {
  const { index, hrefField = "url", titleField = "title", searchPath } = props;
  const search = useRelevanSearch({
    size: props.size ?? 5,
    mode: props.mode ?? "autocomplete",
    ...(index === undefined ? {} : { index }),
  });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { results, queryId, query } = search;
  const shown = open && results.length > 0 && queryId !== undefined;

  function select(hit: SearchHit, position: number) {
    search.trackClick(hit, position);
    setOpen(false);
    if (props.onSelect !== undefined) {
      props.onSelect(hit, position);
      return;
    }
    const href = fieldText(hit, hrefField);
    if (href !== undefined) {
      go(href);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        const next = current + step;
        if (next >= results.length) {
          return -1;
        }
        return next < -1 ? results.length - 1 : next;
      });
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (event.key !== "Enter") {
      return;
    }
    const hit = shown ? results[active] : undefined;
    event.preventDefault();
    if (hit !== undefined) {
      select(hit, active);
    } else if (props.onSubmit !== undefined) {
      props.onSubmit(query.trim());
    } else if (searchPath !== undefined && query.trim().length > 0) {
      go(`${searchPath}?q=${encodeURIComponent(query.trim())}`);
    }
  }

  const optionId = (position: number) => `${listId}-${String(position)}`;
  return (
    <div className={props.className ?? "relevan-search-box"}>
      <input
        type="search"
        role="combobox"
        aria-label={props.label ?? props.placeholder}
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        {...(shown && active >= 0 ? { "aria-activedescendant": optionId(active) } : {})}
        placeholder={props.placeholder}
        value={query}
        onChange={(event) => {
          search.setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => {
          setOpen(true);
        }}
      />
      <SuggestionList
        id={listId}
        optionId={optionId}
        hits={shown ? results : NO_HITS}
        queryId={queryId}
        active={active}
        hrefField={hrefField}
        titleField={titleField}
        {...(index === undefined ? {} : { index })}
        {...(props.linkComponent === undefined ? {} : { linkComponent: props.linkComponent })}
        {...(props.renderHit === undefined ? {} : { renderHit: props.renderHit })}
        onPick={() => {
          setOpen(false);
        }}
      />
    </div>
  );
}
