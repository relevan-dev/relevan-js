"use client";

import { useCallback, useContext, useMemo } from "react";

import { RelevanContext } from "./relevan-context.js";
import { type RelevanRouteClient, createRelevanRouteClient } from "./route-client.js";

/**
 * The route client of the nearest `<RelevanProvider>`, or of `/api/relevan`
 * with no provider. `index` replaces the index of the provider.
 */
export function useRelevanClient(index?: string): RelevanRouteClient {
  const options = useContext(RelevanContext);
  const route = options?.route;
  const sessionCookie = options?.sessionCookie;
  const resolvedIndex = index ?? options?.index;
  return useMemo(
    () =>
      createRelevanRouteClient({
        ...(route === undefined ? {} : { route }),
        ...(resolvedIndex === undefined ? {} : { index: resolvedIndex }),
        ...(sessionCookie === undefined ? {} : { sessionCookie }),
      }),
    [route, resolvedIndex, sessionCookie],
  );
}

/** A function that reports a conversion through the route, such as on a signup button. */
export function useReportConversion(index?: string): RelevanRouteClient["reportConversion"] {
  const client = useRelevanClient(index);
  return useCallback(async (event) => client.reportConversion(event), [client]);
}
