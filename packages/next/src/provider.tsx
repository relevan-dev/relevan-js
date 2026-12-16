"use client";

import { type ReactNode, useMemo } from "react";

import { RelevanContext } from "./relevan-context.js";

/** The props of `<RelevanProvider>`. They are plain values, so a server component can render it. */
export interface RelevanProviderProps {
  /** The path of the route handler. Defaults to `/api/relevan`. */
  route?: string;
  /** The index, when the route serves more than one. */
  index?: string;
  /** Keep the session id in the `relevan_sid` cookie. Defaults to true. Pass false when the reader declines cookies. */
  sessionCookie?: boolean;
  children: ReactNode;
}

/** Sets the route, the index, and the cookie choice of the Relevan components inside it. */
export function RelevanProvider({ route, index, sessionCookie, children }: RelevanProviderProps) {
  const value = useMemo(
    () => ({
      ...(route === undefined ? {} : { route }),
      ...(index === undefined ? {} : { index }),
      ...(sessionCookie === undefined ? {} : { sessionCookie }),
    }),
    [route, index, sessionCookie],
  );
  return <RelevanContext value={value}>{children}</RelevanContext>;
}
