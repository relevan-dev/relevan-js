import type {
  BehaviorEventsResult,
  FeedbackEvent,
  FilterValuesRequest,
  FilterValuesResult,
  ServerBehaviorEvent,
  ServerClickEvent,
  ServerConversionEvent,
  ServerSearchRequest,
} from "./server-types.js";
import type { SearchResponse } from "./types.js";

import { RelevanError } from "./client.js";
import { BROWSER_IMPORT_MESSAGE, isBrowser } from "./server-guard.js";
import {
  API_VERSION,
  DEFAULT_API_BASE_URL,
  FEEDBACK_API_VERSION,
  indexRouteUrl,
} from "./server-urls.js";
import { VERSION } from "./version.js";

/** The default value of the `X-Relevan-Integration` header of the server client. */
export const SERVER_INTEGRATION_HEADER_VALUE = `js-server/${VERSION}`;

/** The prefix of a publishable key, which belongs in `createRelevanClient`. */
const PUBLISHABLE_KEY_PREFIX = "relevan_pub_";

/** The options of `createRelevanServerClient`. */
export interface RelevanServerClientOptions {
  /** A read or write API key of the organization. It is a secret: keep it on the server. */
  apiKey: string;
  /** The slug (or the id) of the organization that owns the indexes. */
  orgSlug: string;
  /** The base URL of the Relevan API. Defaults to `https://api.relevan.dev`. */
  apiBaseUrl?: string;
  /**
   * The `X-Relevan-Integration` header of every request, `<name>/<version>`.
   * Defaults to `SERVER_INTEGRATION_HEADER_VALUE`. A library on top of the client sets its own.
   */
  integration?: string;
  /** The fetch function. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** The options of one request. */
export interface ServerRequestOptions {
  /** Aborts the request. */
  signal?: AbortSignal;
}

/** A client for the private routes of the indexes of one organization. */
export interface RelevanServerClient {
  /** The organization and API that the client calls. */
  readonly orgSlug: string;
  readonly apiBaseUrl: string;
  /** The `X-Relevan-Integration` header of each request. */
  readonly integration: string;
  /** Searches an index. Every response carries `searchContext.queryId`, which feedback needs. */
  search(
    indexName: string,
    request: ServerSearchRequest,
    options?: ServerRequestOptions,
  ): Promise<SearchResponse>;
  /** Sends one feedback event of any action. */
  feedback(indexName: string, event: FeedbackEvent, options?: ServerRequestOptions): Promise<void>;
  /** Sends a `production` click on a result. */
  click(indexName: string, event: ServerClickEvent, options?: ServerRequestOptions): Promise<void>;
  /** Sends a `conversion`, such as a purchase or a signup. */
  conversion(
    indexName: string,
    event: ServerConversionEvent,
    options?: ServerRequestOptions,
  ): Promise<void>;
  /** Sends 1 to 50 behavior events in UBI fields, such as the lines of a purchase. */
  events(
    indexName: string,
    events: ServerBehaviorEvent[],
    options?: ServerRequestOptions,
  ): Promise<BehaviorEventsResult>;
  /** Lists the values of the filterable fields of an index. */
  filterValues(
    indexName: string,
    request?: FilterValuesRequest,
    options?: ServerRequestOptions,
  ): Promise<FilterValuesResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSearchResponse(value: unknown): value is SearchResponse {
  return (
    isRecord(value) &&
    Array.isArray(value["results"]) &&
    isRecord(value["searchContext"]) &&
    typeof value["searchContext"]["queryId"] === "string"
  );
}

function retryAfter(response: Response): number | undefined {
  const value = Number(response.headers.get("retry-after"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function errorFrom(response: Response, route: string): Promise<RelevanError> {
  let message = `Relevan ${route} failed with HTTP ${String(response.status)}`;
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body["message"] === "string") {
      message = body["message"];
    }
  } catch {
    // The body is not JSON.
  }
  return new RelevanError(response.status, message, retryAfter(response));
}

function isBehaviorEventsResult(value: unknown): value is BehaviorEventsResult {
  return (
    isRecord(value) && typeof value["accepted"] === "number" && Array.isArray(value["rejected"])
  );
}

function isFilterValuesResult(value: unknown): value is FilterValuesResult {
  return (
    isRecord(value) &&
    typeof value["count"] === "number" &&
    isRecord(value["fields"]) &&
    isRecord(value["ranges"])
  );
}

async function parsed<T>(
  response: Response,
  route: string,
  guard: (value: unknown) => value is T,
): Promise<T> {
  const result: unknown = await response.json();
  if (!guard(result)) {
    throw new RelevanError(response.status, `Relevan ${route} returned an unknown response`);
  }
  return result;
}

function checkOptions({ apiKey, orgSlug }: RelevanServerClientOptions): void {
  if (isBrowser()) {
    throw new Error(BROWSER_IMPORT_MESSAGE);
  }
  if (!apiKey) {
    throw new Error("createRelevanServerClient needs an apiKey.");
  }
  if (!orgSlug) {
    throw new Error("createRelevanServerClient needs an orgSlug.");
  }
  if (apiKey.startsWith(PUBLISHABLE_KEY_PREFIX)) {
    throw new Error(
      "A publishable key (relevan_pub_...) only works on the public routes. Use createRelevanClient from @relevan-dev/client for it, or pass a read or write API key here.",
    );
  }
}

/**
 * Creates a client for the private routes of the indexes of one organization,
 * with a secret API key. Use it only in server code: a route handler, a server
 * action, a server component, or a backend job. It throws in a browser.
 */
export function createRelevanServerClient(
  options: RelevanServerClientOptions,
): RelevanServerClient {
  checkOptions(options);
  const { apiKey, orgSlug } = options;
  const apiBaseUrl = options.apiBaseUrl ?? DEFAULT_API_BASE_URL;
  const integration = options.integration ?? SERVER_INTEGRATION_HEADER_VALUE;
  const doFetch = options.fetch ?? (async (input, init) => fetch(input, init));
  const headers = {
    "content-type": "application/json",
    "x-api-key": apiKey,
    "x-relevan-integration": integration,
  };

  async function post(
    route: { version: string; indexName: string; name: string },
    body: unknown,
    requestOptions: ServerRequestOptions | undefined,
  ): Promise<Response> {
    const url = indexRouteUrl(apiBaseUrl, route.version, orgSlug, route.indexName, route.name);
    const response = await doFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: requestOptions?.signal ?? null,
    });
    if (!response.ok) {
      throw await errorFrom(response, route.name);
    }
    return response;
  }

  const feedback: RelevanServerClient["feedback"] = async (indexName, event, requestOptions) => {
    await post(
      { version: FEEDBACK_API_VERSION, indexName, name: "feedback" },
      event,
      requestOptions,
    );
  };

  return {
    orgSlug,
    apiBaseUrl,
    integration,
    search: async (indexName, request, requestOptions) => {
      const route = { version: API_VERSION, indexName, name: "search" };
      return parsed(await post(route, request, requestOptions), "search", isSearchResponse);
    },
    feedback,
    click: async (indexName, event, requestOptions) => {
      await feedback(indexName, { actionName: "click", ...event }, requestOptions);
    },
    conversion: async (indexName, event, requestOptions) => {
      await feedback(indexName, { actionName: "conversion", ...event }, requestOptions);
    },
    events: async (indexName, batch, requestOptions) => {
      const route = { version: API_VERSION, indexName, name: "events" };
      const response = await post(route, { events: batch }, requestOptions);
      return parsed(response, "events", isBehaviorEventsResult);
    },
    filterValues: async (indexName, request, requestOptions) => {
      const route = { version: API_VERSION, indexName, name: "filter-values" };
      const response = await post(route, request ?? {}, requestOptions);
      return parsed(response, "filter-values", isFilterValuesResult);
    },
  };
}
