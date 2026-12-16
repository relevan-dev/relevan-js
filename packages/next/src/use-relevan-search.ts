"use client";

import {
  type UseRelevanSearchOptions as ReactSearchOptions,
  type UseRelevanSearchResult,
  useRelevanSearch as useReactSearch,
} from "@relevan-dev/react";

import { useRelevanClient } from "./use-relevan-client.js";

/** The options of `useRelevanSearch`: those of `@relevan-dev/react`, with the client from the provider. */
export interface UseRelevanSearchOptions extends Omit<ReactSearchOptions, "client"> {
  /** The index, when the route serves more than one. */
  index?: string;
}

/**
 * `useRelevanSearch` of `@relevan-dev/react` through the route handler. The
 * search runs on the server with the secret key, and `trackClick` reports a
 * `production` click from the server.
 */
export function useRelevanSearch(options: UseRelevanSearchOptions = {}): UseRelevanSearchResult {
  const { index, ...rest } = options;
  const client = useRelevanClient(index);
  return useReactSearch({ ...rest, client });
}
