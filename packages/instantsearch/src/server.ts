// The entry `@relevan-dev/instantsearch/server`. It imports
// `@relevan-dev/client/server`, which throws when it loads in a browser, so a
// secret key cannot reach the page.

export {
  createRelevanInstantSearchHandler,
  type RelevanInstantSearchHandler,
  type RelevanInstantSearchHandlerOptions,
  type ServerConversionInput,
} from "./server-handler.js";
export type { CookieSource } from "./server-conversion.js";
export { CLICKS_COOKIE, SESSION_COOKIE } from "./server-cookies.js";
export { INTEGRATION_HEADER_VALUE } from "./integration.js";
export { VERSION } from "./version.js";
