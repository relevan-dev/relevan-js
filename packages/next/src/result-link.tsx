"use client";

import type { AnchorHTMLAttributes, ComponentType, MouseEvent, ReactNode } from "react";

import NextLink from "next/link";

import { useRelevanClient } from "./use-relevan-client.js";

/** A link component, such as `next/link`, that takes `href` and the props of an anchor. */
export type LinkComponent = ComponentType<
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode }
>;

/** The props of `<ResultLink>`. */
export interface ResultLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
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
  /** The link component. Defaults to `Link` of `next/link`, so a result opens with client-side navigation. */
  linkComponent?: LinkComponent;
}

/**
 * A link to a search result that reports the click to Relevan through the
 * route handler when the reader follows it. Use it for results that a server
 * component renders with its own markup.
 */
export function ResultLink(props: ResultLinkProps) {
  const { queryId, objectId, position, sessionId, index, linkComponent, onClick, ...anchor } =
    props;
  const client = useRelevanClient(index);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    void client.trackClick({
      queryId,
      objectId,
      position,
      ...(sessionId === undefined ? {} : { sessionId }),
    });
    onClick?.(event);
  };
  const Link = linkComponent ?? NextLink;
  return <Link {...anchor} onClick={handleClick} />;
}
