export {
  RELEVAN_CONTEXT,
  type RelevanContext,
  type RelevanOptions,
  type RelevanVueClient,
  provideRelevan,
  useRelevanContext,
} from "./context.js";
export { type RelevanPublishableOptions, publishableClient } from "./publishable-client.js";
export {
  createRelevan,
  createRelevanClickDirective,
  type RelevanClickValue,
  type RelevanPlugin,
} from "./plugin.js";
export {
  ROUTE_SESSION_STORAGE_KEY,
  createRelevanRouteClient,
  type RelevanRouteClient,
  type RelevanRouteClientOptions,
} from "./route-client.js";
export {
  DEFAULT_ROUTE,
  INTEGRATION_HEADER_VALUE,
  SESSION_MODE_HEADER,
  type ConversionEvent,
  type ResultClickEvent,
  type RouteSearchBody,
} from "./shared.js";
export { RelevanResultLink, type RelevanResultLinkProps } from "./result-link.js";
export { RelevanResults, type RelevanResultsProps } from "./results.js";
export { RelevanSearchBox, type RelevanSearchBoxProps } from "./search-box.js";
export {
  type UseRelevanSearchOptions,
  type UseRelevanSearchResult,
  useRelevanSearch,
} from "./use-relevan-search.js";
export { useReportConversion } from "./use-report-conversion.js";
export type { SearchHit, SearchResponse } from "@relevan-dev/client";
export { VERSION } from "./version.js";
