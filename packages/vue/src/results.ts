import type { SearchResponse } from "@relevan-dev/client";

import { defineComponent, h } from "vue";

import { fieldText, hitTitle } from "./hit-fields.js";
import { RelevanResultLink } from "./result-link.js";

/** The props of `<RelevanResults>`. */
export interface RelevanResultsProps {
  /** The response of a search, such as of the route or of `useFetch`. */
  response: Pick<SearchResponse, "results" | "searchContext">;
  /** The document field of the link of each result. Defaults to `url`. */
  hrefField?: string;
  /** The document field of the title. Defaults to `title`. The id shows when it is empty. */
  titleField?: string;
  /** The document field of a line of text under the title. */
  snippetField?: string;
  /** The index, when the route serves more than one. */
  index?: string;
}

/**
 * A list of search results whose links report each click to Relevan, with the
 * queryId of the response and the position of the result. The page writes no
 * feedback code.
 *
 * Slots: `hit` ({ hit, position }) renders the inside of the link of a result,
 * and `empty` shows when there are no results.
 */
export const RelevanResults = defineComponent(
  (props: RelevanResultsProps, { slots }) =>
    () => {
      const { response, snippetField } = props;
      const hrefField = props.hrefField ?? "url";
      const titleField = props.titleField ?? "title";
      const { queryId, sessionId } = response.searchContext;
      if (response.results.length === 0) {
        return slots["empty"] === undefined
          ? null
          : h("div", { class: "relevan-results-empty" }, slots["empty"]());
      }
      return h(
        "ol",
        { class: "relevan-results" },
        response.results.map((hit, position) => {
          const snippet = fieldText(hit, snippetField);
          return h("li", { key: hit.id, class: "relevan-result" }, [
            h(
              RelevanResultLink,
              {
                href: fieldText(hit, hrefField) ?? "#",
                queryId,
                objectId: hit.id,
                position,
                ...(sessionId ? { sessionId } : {}),
                ...(props.index === undefined ? {} : { index: props.index }),
              },
              { default: () => slots["hit"]?.({ hit, position }) ?? hitTitle(hit, titleField) },
            ),
            snippet === undefined ? null : h("p", { class: "relevan-result-snippet" }, snippet),
          ]);
        }),
      );
    },
  {
    name: "RelevanResults",
    props: ["response", "hrefField", "titleField", "snippetField", "index"],
  },
);
