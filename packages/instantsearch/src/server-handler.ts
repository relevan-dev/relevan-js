import {
  type RelevanServerClient,
  type RelevanServerClientOptions,
  createRelevanServerClient,
} from "@relevan-dev/client/server";

import { DEFAULT_FACET_DEBOUNCE_MS, type ValuesDebounce, createValuesDebounce } from "./backend.js";
import { INTEGRATION_HEADER_VALUE } from "./integration.js";
import { type CookieSource, reportServerConversion } from "./server-conversion.js";
import { type RouteContext, feedbackRoute, json, searchRoute } from "./server-routes.js";

/** The options of `createRelevanInstantSearchHandler`. */
export interface RelevanInstantSearchHandlerOptions extends Omit<
  RelevanServerClientOptions,
  "integration"
> {
  /**
   * The Relevan indexes that the browser may search, by the `indexName` of
   * InstantSearch. A request for another index gets 403.
   */
  indexes: readonly string[];
  /** The id of the signed-in user of a request, sent as `customerId` with searches and feedback. */
  customerId?: (request: Request) => string | undefined | Promise<string | undefined>;
  /**
   * Sets the `relevan_sid` and `relevan_clicks` cookies, first-party and
   * HttpOnly, for 30 minutes, so that `reportConversion` on a later request
   * finds the session and the clicked search. Defaults to true. Turn it off
   * until the visitor consents, if your consent rules require it.
   */
  cookies?: boolean;
  /**
   * Sends the conversions that InstantSearch reports from the browser.
   * Defaults to true. A browser can forge them, so turn it off and call
   * `reportConversion` from your server when the conversion happens there.
   */
  browserConversions?: boolean;
  /**
   * While a visitor types, the milliseconds that a search waits after its
   * results before it asks for facet counts. A newer search of the session
   * in that time skips the call. Defaults to 150. Set 0 to ask on every search.
   */
  facetDebounceMs?: number;
  /** Gets each warning, such as a feedback call that failed. Defaults to `console.warn`. */
  onWarning?: (message: string) => void;
}

/** A conversion that server code reports. */
export interface ServerConversionInput {
  /** The id of the result that converted. Defaults to the last clicked result. */
  objectId?: string;
  /** A short name of the conversion, such as `purchase` or `signup`. */
  label?: string;
  /** The index of the result. Defaults to the only index in `indexes`. */
  indexName?: string;
  /** The queryId of the search. Defaults to the search of the clicked result, from the cookie. */
  queryId?: string;
  sessionId?: string;
  customerId?: string;
}

/** A request handler for the InstantSearch adapter, with `reportConversion`. */
export interface RelevanInstantSearchHandler {
  /** Answers a POST from `createRelevanInstantSearch({ endpoint })`. */
  (request: Request): Promise<Response>;
  /**
   * Reports a conversion from server code, such as a checkout or a signup. It
   * reads the session and the clicked search from the cookies of the request.
   * Resolves to true when Relevan took it. It never rejects.
   */
  reportConversion(from: CookieSource, event: ServerConversionInput): Promise<boolean>;
}

const MAX_DEBOUNCED_SESSIONS = 1000;

/** The facet debounce of each session, for the most recent sessions that this server instance saw. */
function sessionDebounces(delayMs: number) {
  const sessions = new Map<string, ValuesDebounce>();
  return (sessionId: string | undefined): ValuesDebounce | undefined => {
    if (sessionId === undefined || delayMs <= 0) {
      return undefined;
    }
    const debounce = sessions.get(sessionId) ?? createValuesDebounce(delayMs);
    sessions.delete(sessionId);
    sessions.set(sessionId, debounce);
    const [oldest] = sessions.keys();
    if (sessions.size > MAX_DEBOUNCED_SESSIONS && oldest !== undefined) {
      sessions.delete(oldest);
    }
    return debounce;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Creates the server side of the adapter: a request handler for one POST
 * route, such as a Next.js route handler at `app/api/relevan/route.ts`. It
 * searches with a secret key, lists facet values, and sends the clicks and
 * conversions of InstantSearch to Relevan as `production` feedback with the
 * session of the visitor. Every request carries `X-Relevan-Integration: instantsearch/<version>`.
 */
export function createRelevanInstantSearchHandler(
  options: RelevanInstantSearchHandlerOptions,
): RelevanInstantSearchHandler {
  let client: RelevanServerClient | undefined;
  // The client is made on the first request, so that a build step with no key can load the module.
  function serverClient(): RelevanServerClient {
    client ??= createRelevanServerClient({
      apiKey: options.apiKey,
      orgSlug: options.orgSlug,
      integration: INTEGRATION_HEADER_VALUE,
      ...(options.apiBaseUrl === undefined ? {} : { apiBaseUrl: options.apiBaseUrl }),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    });
    return client;
  }
  const context: RouteContext = {
    get client() {
      return serverClient();
    },
    indexes: options.indexes,
    cookies: options.cookies ?? true,
    browserConversions: options.browserConversions ?? true,
    customerId: options.customerId,
    debounceFor: sessionDebounces(options.facetDebounceMs ?? DEFAULT_FACET_DEBOUNCE_MS),
    warn: (message) => {
      (options.onWarning ?? console.warn)(`[relevan/instantsearch] ${message}`);
    },
  };

  async function handle(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return json({ message: "Use POST." }, 405);
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = undefined;
    }
    if (!isRecord(body)) {
      return json({ message: "The body must be a JSON object." }, 400);
    }
    if (body["action"] === "search") {
      return searchRoute(context, request, body);
    }
    if (body["action"] === "feedback") {
      return feedbackRoute(context, request, body);
    }
    return json({ message: "The action must be search or feedback." }, 400);
  }

  return Object.assign(handle, {
    reportConversion: async (from: CookieSource, event: ServerConversionInput) =>
      reportServerConversion(context, from, event),
  });
}
