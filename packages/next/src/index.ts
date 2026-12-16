export {
  ATTRIBUTION_COOKIE,
  DEFAULT_ROUTE,
  INTEGRATION_HEADER_VALUE,
  SESSION_COOKIE,
  type ConversionEvent,
} from "./shared.js";
export { RelevanProvider, type RelevanProviderProps } from "./provider.js";
export { useRelevanClient, useReportConversion } from "./use-relevan-client.js";
export { type LinkComponent, ResultLink, type ResultLinkProps } from "./result-link.js";
export {
  ROUTE_SESSION_STORAGE_KEY,
  createRelevanRouteClient,
  type RelevanRouteClient,
  type RelevanRouteClientOptions,
  type RouteClickEvent,
} from "./route-client.js";
export { SearchBox, type SearchBoxProps } from "./search-box.js";
export { SearchResults, type SearchResultsProps } from "./search-results.js";
export { useRelevanSearch, type UseRelevanSearchOptions } from "./use-relevan-search.js";
export type { UseRelevanSearchResult } from "@relevan-dev/react";
export type { SearchHit, SearchResponse } from "@relevan-dev/client";
export { VERSION } from "./version.js";
