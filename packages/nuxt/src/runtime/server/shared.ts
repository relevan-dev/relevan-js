// Names that the route, the server utils, and the module share.

import { VERSION } from "../../version.js";

/** The value of the `X-Relevan-Integration` header of every request from this module. */
export const INTEGRATION_HEADER_VALUE = `nuxt/${VERSION}`;

/** The first-party cookie that holds the Relevan session id. */
export const SESSION_COOKIE = "relevan_sid";

/** The first-party cookie that holds the recent clicks, so a conversion finds its search. */
export const ATTRIBUTION_COOKIE = "relevan_attr";

/**
 * A request header from the browser: `storage` means the reader declined the
 * cookie, so the route reads the session id from the body and sets no cookie.
 * It is `SESSION_MODE_HEADER` of `@relevan-dev/vue`.
 */
export const SESSION_MODE_HEADER = "x-relevan-session";
