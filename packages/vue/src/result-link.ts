import { defineComponent, h } from "vue";

import { useRelevanContext } from "./context.js";

/** The props of `<RelevanResultLink>`. */
export interface RelevanResultLinkProps {
  href: string;
  /** The queryId of the search that returned the result. */
  queryId: string;
  /** The id of the result. */
  objectId: string;
  /** The 0-based position of the result in the response. */
  position: number;
  /** The session id of the search, from `searchContext.sessionId`. */
  sessionId?: string;
  /** The index, when the route serves more than one. */
  index?: string;
}

/**
 * A link to a search result that reports the click to Relevan when the reader
 * follows it. It renders the `linkComponent` of `createRelevan`, such as
 * `NuxtLink`, or an `<a>`.
 */
export const RelevanResultLink = defineComponent(
  (props: RelevanResultLinkProps, { slots }) => {
    const context = useRelevanContext();
    function onClick() {
      void context.clientFor(props.index).trackClick({
        queryId: props.queryId,
        objectId: props.objectId,
        position: props.position,
        ...(props.sessionId === undefined ? {} : { sessionId: props.sessionId }),
      });
    }
    return () => {
      const link = context.linkComponent;
      if (link === undefined) {
        return h("a", { href: props.href, onClick }, slots["default"]?.());
      }
      return h(link, { to: props.href, onClick }, { default: () => slots["default"]?.() });
    };
  },
  {
    name: "RelevanResultLink",
    props: ["href", "queryId", "objectId", "position", "sessionId", "index"],
  },
);
