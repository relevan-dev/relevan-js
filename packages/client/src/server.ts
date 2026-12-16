// The entry `@relevan-dev/client/server`. Its `browser` export condition
// resolves to server-browser.ts instead, and the check below catches a bundler
// that ignores the condition.

import { BROWSER_IMPORT_MESSAGE, isBrowser } from "./server-guard.js";

if (isBrowser()) {
  throw new Error(BROWSER_IMPORT_MESSAGE);
}

export { RelevanError } from "./client.js";
export {
  SERVER_INTEGRATION_HEADER_VALUE,
  createRelevanServerClient,
  type RelevanServerClient,
  type RelevanServerClientOptions,
  type ServerRequestOptions,
} from "./server-client.js";
export type {
  BehaviorEventsResult,
  FeedbackAction,
  FeedbackEvent,
  FeedbackGrade,
  FeedbackSource,
  FieldFilterValues,
  FieldRangeValues,
  FilterValuesRequest,
  FilterValuesResult,
  SearchJudgmentResult,
  ServerBehaviorEvent,
  ServerClickEvent,
  ServerConversionEvent,
  ServerSearchRequest,
} from "./server-types.js";
export type {
  RangeFilter,
  SearchContext,
  SearchFilter,
  SearchHit,
  SearchRequest,
  SearchResponse,
  TermFilter,
  TermsFilter,
} from "./types.js";
export {
  API_VERSION,
  DEFAULT_API_BASE_URL,
  FEEDBACK_API_VERSION,
  indexRouteUrl,
} from "./server-urls.js";
export { VERSION } from "./version.js";
