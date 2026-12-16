import {
  RelevanError,
  type RelevanServerClient,
  type SearchFilter,
  type ServerSearchRequest,
} from "@relevan-dev/client/server";

import {
  type Attribution,
  attributedSearch,
  attributionSetCookie,
  findAttribution,
  isId,
  parseAttributions,
  readCookie,
  sessionSetCookie,
} from "./server-cookies.js";
import { defaultIndex, relevan } from "./server-env.js";
import { RouteError, checkOrigin, json, optionalInteger, readBody } from "./server-route-http.js";
import { ATTRIBUTION_COOKIE, SESSION_COOKIE, SESSION_MODE_HEADER } from "./shared.js";

/** The longest query that the route passes on. */
const MAX_QUERY_LENGTH = 1000;

/** The longest conversion label, as on the feedback route. */
const MAX_LABEL_LENGTH = 200;

/** The options of `relevanRoute`. */
export interface RelevanRouteOptions {
  /** The index that the route searches. Defaults to `RELEVAN_INDEX`. */
  index?: string;
  /** More indexes that the page may name in a request. The page can name no other index. */
  indexes?: string[];
  /** The server client. Defaults to `relevan()`, from the environment. */
  client?: RelevanServerClient;
  /** The id of the logged-in user of a request, if any, such as from your auth session. Relevan stores only its hash. */
  customerId?: (request: Request) => string | undefined | Promise<string | undefined>;
  /** Changes each search before it runs, such as to add the partition or a filter of the user. */
  transformSearch?: (
    search: ServerSearchRequest,
    context: { index: string; request: Request },
  ) => ServerSearchRequest | Promise<ServerSearchRequest>;
  /** Accept conversions that the page posts to `{route}/conversion`. Defaults to true. */
  conversions?: boolean;
  /** Keep the session id in the `relevan_sid` cookie. Defaults to true. */
  sessionCookie?: boolean;
}

/** The handlers of the route, for `export const { POST } = relevanRoute()`. */
export interface RelevanRouteHandlers {
  POST: (request: Request) => Promise<Response>;
}

/** What one request of the route knows. */
interface RouteContext {
  request: Request;
  body: Record<string, unknown>;
  index: string;
  client: RelevanServerClient;
  /** True when the route reads and sets the session cookie. */
  cookies: boolean;
  /** The session id of the cookie, or with no cookie mode, of the body. */
  sessionId: string | undefined;
  customerId: string | undefined;
  secure: boolean;
  now: number;
}

function resolveIndex(options: RelevanRouteOptions, requested: unknown): string {
  const fallback = options.index ?? defaultIndex();
  const allowed = new Set([
    ...(fallback === undefined ? [] : [fallback]),
    ...(options.indexes ?? []),
  ]);
  if (allowed.size === 0) {
    throw new RouteError(500, "Set RELEVAN_INDEX, or pass index to relevanRoute().");
  }
  const index = requested ?? fallback ?? options.indexes?.[0];
  if (typeof index !== "string" || !allowed.has(index)) {
    throw new RouteError(400, "The route does not search this index.");
  }
  return index;
}

async function routeContext(request: Request, options: RelevanRouteOptions): Promise<RouteContext> {
  checkOrigin(request);
  const body = await readBody(request);
  const index = resolveIndex(options, body["index"]);
  const cookies =
    options.sessionCookie !== false && request.headers.get(SESSION_MODE_HEADER) !== "storage";
  const fromCookie = cookies
    ? readCookie(request.headers.get("cookie"), SESSION_COOKIE)
    : undefined;
  const fromBody = isId(body["sessionId"]) ? body["sessionId"] : undefined;
  return {
    request,
    body,
    index,
    client: options.client ?? relevan(),
    cookies,
    sessionId: isId(fromCookie) ? fromCookie : fromBody,
    customerId: await options.customerId?.(request),
    secure: new URL(request.url).protocol === "https:",
    now: Math.floor(Date.now() / 1000),
  };
}

function searchRequest(context: RouteContext): ServerSearchRequest {
  const { body } = context;
  const { query, mode, filters } = body;
  if (typeof query !== "string" || query.trim().length === 0 || query.length > MAX_QUERY_LENGTH) {
    throw new RouteError(400, `query must be text of 1 to ${String(MAX_QUERY_LENGTH)} characters.`);
  }
  if (mode !== undefined && mode !== "search" && mode !== "autocomplete") {
    throw new RouteError(400, 'mode must be "search" or "autocomplete".');
  }
  if (filters !== undefined && !Array.isArray(filters)) {
    throw new RouteError(400, "filters must be an array.");
  }
  const size = optionalInteger(body["size"], "size", 1, 100);
  const from = optionalInteger(body["from"], "from", 0, 500);
  return {
    query,
    ...(mode === undefined ? {} : { mode }),
    // The API validates each filter.
    ...(filters === undefined ? {} : { filters: filters as SearchFilter[] }), // oxlint-disable-line typescript/no-unsafe-type-assertion -- the API checks the filters and answers 400
    ...(size === undefined ? {} : { size }),
    ...(from === undefined ? {} : { from }),
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
  };
}

async function handleSearch(context: RouteContext, options: RelevanRouteOptions) {
  const base = searchRequest(context);
  const request =
    options.transformSearch === undefined
      ? base
      : await options.transformSearch(base, { index: context.index, request: context.request });
  const response = await context.client.search(context.index, request);
  const { sessionId } = response.searchContext;
  const cookies =
    context.cookies && isId(sessionId) ? [sessionSetCookie(sessionId, context.secure)] : [];
  return json(response, 200, cookies);
}

async function handleClick(context: RouteContext) {
  const { body, index, now } = context;
  const { queryId, objectId } = body;
  if (!isId(queryId) || !isId(objectId)) {
    throw new RouteError(400, "A click needs queryId and objectId.");
  }
  const position = optionalInteger(body["position"], "position", 0, 10_000);
  if (position === undefined) {
    throw new RouteError(400, "A click needs the 0-based position of the result.");
  }
  await context.client.click(index, {
    queryId,
    objectId,
    position,
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
  });
  if (!context.cookies) {
    return json({ ok: true }, 202);
  }
  const previous = parseAttributions(
    readCookie(context.request.headers.get("cookie"), ATTRIBUTION_COOKIE),
    now,
  );
  const click: Attribution = { index, objectId, queryId, position, at: now };
  const cookies = [attributionSetCookie(previous, click, context.secure)];
  if (context.sessionId !== undefined) {
    cookies.push(sessionSetCookie(context.sessionId, context.secure));
  }
  return json({ ok: true }, 202, cookies);
}

async function handleConversion(context: RouteContext) {
  const { body, index, now } = context;
  const { label, objectId, queryId } = body;
  if (
    label !== undefined &&
    (typeof label !== "string" || label.length === 0 || label.length > MAX_LABEL_LENGTH)
  ) {
    throw new RouteError(400, `label must be text of 1 to ${String(MAX_LABEL_LENGTH)} characters.`);
  }
  if ((objectId !== undefined && !isId(objectId)) || (queryId !== undefined && !isId(queryId))) {
    throw new RouteError(400, "objectId and queryId must be ids of 1 to 200 characters.");
  }
  const attributions = context.cookies
    ? parseAttributions(readCookie(context.request.headers.get("cookie"), ATTRIBUTION_COOKIE), now)
    : [];
  const click = objectId === undefined ? undefined : findAttribution(attributions, objectId, index);
  const event = {
    ...(label === undefined ? {} : { label }),
    ...(objectId === undefined ? {} : { objectId }),
    ...attributedSearch(queryId, click),
    ...(context.sessionId === undefined ? {} : { sessionId: context.sessionId }),
    ...(context.customerId === undefined ? {} : { customerId: context.customerId }),
  };
  if (
    event.queryId === undefined &&
    event.sessionId === undefined &&
    event.customerId === undefined
  ) {
    throw new RouteError(400, "The conversion has no search, session, or customer to tie it to.");
  }
  await context.client.conversion(index, event);
  return json({ ok: true }, 202);
}

function errorResponse(error: unknown): Response {
  if (error instanceof RouteError) {
    return json({ message: error.message }, error.status);
  }
  if (error instanceof RelevanError) {
    // A 4xx of the API is about the request, so the page sees it. A 5xx is not the page's fault.
    const status = error.status >= 400 && error.status < 500 ? error.status : 502;
    return json({ message: error.message }, status);
  }
  console.error("@relevan-dev/next route failed", error);
  return json({ message: "The Relevan route failed." }, 500);
}

/**
 * The route handler of `app/api/relevan/[...path]/route.ts`. It serves
 * `POST /search` (search and autocomplete), `POST /click`, and
 * `POST /conversion` with the secret key of the server, so clicks and
 * conversions reach Relevan as `production` feedback.
 */
export function relevanRoute(options: RelevanRouteOptions = {}): RelevanRouteHandlers {
  async function POST(request: Request): Promise<Response> {
    try {
      const action = new URL(request.url).pathname.split("/").findLast((part) => part.length > 0);
      if (action !== "search" && action !== "click" && action !== "conversion") {
        return json({ message: "Not found." }, 404);
      }
      if (action === "conversion" && options.conversions === false) {
        return json({ message: "This route takes no conversions." }, 404);
      }
      const context = await routeContext(request, options);
      if (action === "search") {
        return await handleSearch(context, options);
      }
      return action === "click" ? await handleClick(context) : await handleConversion(context);
    } catch (error) {
      return errorResponse(error);
    }
  }
  return { POST };
}
