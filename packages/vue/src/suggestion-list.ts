import type { SearchHit } from "@relevan-dev/client";

import { type Ref, type Slot, type VNode, h } from "vue";

import { fieldText, hitTitle } from "./hit-fields.js";
import { RelevanResultLink } from "./result-link.js";

/** What the dropdown of `<RelevanSearchBox>` shows. */
export interface SuggestionListProps {
  id: string;
  optionId: (position: number) => string;
  hits: readonly SearchHit[];
  queryId: string | undefined;
  sessionId: string | undefined;
  active: number;
  hrefField: string;
  titleField: string;
  index: string | undefined;
  hitSlot: Slot | undefined;
  onPick: () => void;
}

/** The dropdown of `<RelevanSearchBox>`. Each suggestion is a link that reports its click. */
export function suggestionList(props: SuggestionListProps): VNode {
  const { queryId, sessionId, index } = props;
  const hits = queryId === undefined ? [] : props.hits;
  return h(
    "ul",
    { id: props.id, role: "listbox", hidden: hits.length === 0 },
    hits.map((hit, position) =>
      h(
        "li",
        {
          key: hit.id,
          id: props.optionId(position),
          role: "option",
          "aria-selected": position === props.active,
        },
        [
          h(
            RelevanResultLink,
            {
              href: fieldText(hit, props.hrefField) ?? "#",
              queryId: queryId ?? "",
              objectId: hit.id,
              position,
              tabindex: -1,
              ...(sessionId === undefined ? {} : { sessionId }),
              ...(index === undefined ? {} : { index }),
              onClick: props.onPick,
            },
            {
              default: () => props.hitSlot?.({ hit, position }) ?? hitTitle(hit, props.titleField),
            },
          ),
        ],
      ),
    ),
  );
}

/** The active suggestion after an arrow key: past either end, none is active. */
function nextActive(active: number, step: number, count: number): number {
  const next = active + step;
  if (next >= count) {
    return -1;
  }
  return next < -1 ? count - 1 : next;
}

/**
 * Moves the active suggestion with the arrow keys, and closes the list on
 * Escape. It returns true for Enter, which the search box handles.
 */
export function listKey(
  event: KeyboardEvent,
  open: Ref<boolean>,
  active: Ref<number>,
  count: number,
): boolean {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    open.value = true;
    active.value = nextActive(active.value, event.key === "ArrowDown" ? 1 : -1, count);
    return false;
  }
  if (event.key === "Escape") {
    open.value = false;
    active.value = -1;
    return false;
  }
  return event.key === "Enter";
}
