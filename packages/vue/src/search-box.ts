import type { SearchHit } from "@relevan-dev/client";

import { computed, defineComponent, h, ref, useId } from "vue";

import { useRelevanContext } from "./context.js";
import { fieldText } from "./hit-fields.js";
import { listKey, suggestionList } from "./suggestion-list.js";
import { useRelevanSearch } from "./use-relevan-search.js";

/** The props of `<RelevanSearchBox>`. */
export interface RelevanSearchBoxProps {
  /** The index, when the route serves more than one. */
  index?: string;
  /** The number of suggestions. Defaults to 5. */
  size?: number;
  /**
   * The search mode of the suggestions as the reader types. Defaults to
   * `autocomplete`, with a fallback to `search` on an index with no
   * autocomplete field.
   */
  mode?: "search" | "autocomplete";
  /** The fewest characters before the box searches as the reader types. Defaults to 2. */
  minQueryLength?: number;
  /** The document field of the link of each suggestion. Defaults to `url`. */
  hrefField?: string;
  /** The document field of the title. Defaults to `title`. */
  titleField?: string;
  /** Where Enter with no picked suggestion goes, as `{searchPath}?q={query}`, such as `/search`. */
  searchPath?: string;
  placeholder?: string;
  /** The accessible name of the input. Defaults to the placeholder. */
  label?: string;
  /** `@select`: the reader picked a suggestion with Enter, after the click is reported. Without it, the link opens. */
  onSelect?: (hit: SearchHit, position: number) => void;
  /**
   * `@submit`: Enter with no picked suggestion. Without it, the page goes to
   * `searchPath`. With neither, the box runs a full search in mode `search`
   * and shows its results.
   */
  onSubmit?: (query: string) => void;
}

/**
 * A search box with a dropdown of suggestions as the reader types. Picking a
 * suggestion, by a click or by Enter, reports the click to Relevan with its
 * queryId and position.
 *
 * Slot: `hit` ({ hit, position }) renders the inside of a suggestion.
 */
export const RelevanSearchBox = defineComponent(
  (props: RelevanSearchBoxProps, { slots }) => {
    const context = useRelevanContext();
    const search = useRelevanSearch({
      ...(props.index === undefined ? {} : { index: props.index }),
      size: () => props.size ?? 5,
      mode: () => props.mode,
      minQueryLength: () => props.minQueryLength,
    });
    const active = ref(-1);
    const open = ref(false);
    const listId = useId();
    const shown = computed(
      () => open.value && search.results.value.length > 0 && search.queryId.value !== undefined,
    );
    const hrefField = () => props.hrefField ?? "url";
    const optionId = (position: number) => `${listId}-${String(position)}`;

    function select(hit: SearchHit, position: number) {
      search.trackClick(hit, position);
      open.value = false;
      if (props.onSelect !== undefined) {
        props.onSelect(hit, position);
        return;
      }
      const href = fieldText(hit, hrefField());
      if (href !== undefined) {
        context.navigate(href);
      }
    }

    function submit() {
      const query = search.query.value.trim();
      if (props.onSubmit !== undefined) {
        props.onSubmit(query);
      } else if (props.searchPath !== undefined && query.length > 0) {
        context.navigate(`${props.searchPath}?q=${encodeURIComponent(query)}`);
      } else if (props.searchPath === undefined) {
        search.submit();
        open.value = true;
      }
    }

    function onKeydown(event: KeyboardEvent) {
      if (!listKey(event, open, active, search.results.value.length)) {
        return;
      }
      event.preventDefault();
      const hit = shown.value ? search.results.value[active.value] : undefined;
      if (hit === undefined) {
        submit();
      } else {
        select(hit, active.value);
      }
    }

    return () =>
      h("div", { class: "relevan-search-box" }, [
        h("input", {
          type: "search",
          role: "combobox",
          "aria-label": props.label ?? props.placeholder,
          "aria-expanded": shown.value,
          "aria-controls": listId,
          "aria-autocomplete": "list",
          "aria-activedescendant":
            shown.value && active.value >= 0 ? optionId(active.value) : undefined,
          placeholder: props.placeholder,
          value: search.query.value,
          onInput: (event: Event) => {
            if (event.target instanceof HTMLInputElement) {
              search.query.value = event.target.value;
            }
            active.value = -1;
            open.value = true;
          },
          onKeydown,
          onFocus: () => {
            open.value = true;
          },
        }),
        suggestionList({
          id: listId,
          optionId,
          hits: shown.value ? search.results.value : [],
          queryId: search.queryId.value,
          sessionId: search.sessionId.value,
          active: active.value,
          hrefField: hrefField(),
          titleField: props.titleField ?? "title",
          index: props.index,
          hitSlot: slots["hit"],
          onPick: () => {
            open.value = false;
          },
        }),
      ]);
  },
  {
    name: "RelevanSearchBox",
    props: [
      "index",
      "size",
      "mode",
      "minQueryLength",
      "hrefField",
      "titleField",
      "searchPath",
      "placeholder",
      "label",
      "onSelect",
      "onSubmit",
    ],
  },
);
