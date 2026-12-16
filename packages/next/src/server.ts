// The entry `@relevan-dev/next/server`. `server-only` makes a Next.js build
// fail when a client component imports it, so the secret key never reaches the page.
// oxlint-disable-next-line import/no-unassigned-import -- server-only has only the side effect of failing a client build
import "server-only";

export {
  createRelevanServerClient,
  FEEDBACK_API_VERSION,
  RelevanError,
  type FeedbackEvent,
  type RelevanServerClient,
  type SearchHit,
  type SearchResponse,
  type ServerSearchRequest,
} from "@relevan-dev/client/server";
export {
  type ReportConversionOptions,
  type ServerConversionEvent,
  reportConversion,
} from "./server-conversion.js";
export { type RelevanEnvOptions, relevan } from "./server-env.js";
export { type CookieSource } from "./server-request-cookies.js";
export {
  type RelevanRouteHandlers,
  type RelevanRouteOptions,
  relevanRoute,
} from "./server-route.js";
export { type ServerSearch, type ServerSearchOptions, search } from "./server-search.js";
export {
  ATTRIBUTION_COOKIE,
  INTEGRATION_HEADER_VALUE,
  SESSION_COOKIE,
  type ConversionEvent,
} from "./shared.js";
export { VERSION } from "./version.js";
