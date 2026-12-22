import { type RelevanServerClient, RelevanError } from "@relevan-dev/client/server";

import { readQueries } from "./algolia-request.js";
import { type SearchBackend, type ValuesDebounce, answerQueries } from "./backend.js";
import {
  CLICKS_COOKIE,
  SESSION_COOKIE,
  type StoredClick,
  clicksCookieValue,
  parseCookies,
  readClicks,
  serializeCookie,
} from "./server-cookies.js";
import { readFeedbackEvents } from "./server-events.js";

/** What the routes of the handler share. */
export interface RouteContext {
  client: RelevanServerClient;
  indexes: readonly string[];
  cookies: boolean;
  browserConversions: boolean;
  customerId: ((request: Request) => string | undefined | Promise<string | undefined>) | undefined;
  /** The debounce of the facet counts of a session. */
  debounceFor(sessionId: string | undefined): ValuesDebounce | undefined;
  warn(message: string): void;
}

const MAX_REQUESTS = 50;
const MAX_ID_LENGTH = 200;

/** A JSON response, with the given `Set-Cookie` values. */
export function json(body: unknown, status: number, cookies: string[] = []): Response {
  const headers = new Headers({ "content-type": "application/json" });
  for (const cookie of cookies) {
    headers.append("set-cookie", cookie);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

/** A session or customer id of the length that Relevan takes. */
export function idOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH
    ? value
    : undefined;
}

/** The session id and customer id of a request. */
async function idsOf(context: RouteContext, request: Request, body: Record<string, unknown>) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = idOrUndefined(body["sessionId"]) ?? idOrUndefined(cookies.get(SESSION_COOKIE));
  const customerId = idOrUndefined(await context.customerId?.(request));
  return {
    cookies,
    ids: {
      ...(sessionId === undefined ? {} : { sessionId }),
      ...(customerId === undefined ? {} : { customerId }),
    },
  };
}

function isSecure(request: Request): boolean {
  return request.url.startsWith("https:");
}

function warnOnce(context: RouteContext) {
  const warned = new Set<string>();
  return (message: string) => {
    if (!warned.has(message)) {
      warned.add(message);
      context.warn(message);
    }
  };
}

/** Answers the multi-search of InstantSearch from Relevan. */
export async function searchRoute(
  context: RouteContext,
  request: Request,
  body: Record<string, unknown>,
): Promise<Response> {
  const queries = readQueries(body["requests"]).slice(0, MAX_REQUESTS);
  const denied = queries.find((query) => !context.indexes.includes(query.indexName));
  if (denied !== undefined) {
    return json(
      { message: `The index ${JSON.stringify(denied.indexName)} is not searchable here.` },
      403,
    );
  }
  const { ids } = await idsOf(context, request, body);
  const { client } = context;
  const debounce = context.debounceFor(ids.sessionId);
  const backend: SearchBackend = {
    search: async (indexName, searchRequest) =>
      client.search(indexName, { ...searchRequest, ...ids }),
    filterValues: async (indexName, valuesRequest) => client.filterValues(indexName, valuesRequest),
    warn: warnOnce(context),
    ...(debounce === undefined ? {} : { debounce }),
  };
  try {
    const answer = await answerQueries(queries, backend);
    const sessionId = answer.sessionId ?? ids.sessionId;
    const cookies =
      context.cookies && sessionId !== undefined
        ? [serializeCookie(SESSION_COOKIE, sessionId, isSecure(request))]
        : [];
    const session = sessionId === undefined ? {} : { sessionId };
    return json({ results: answer.results, ...session }, 200, cookies);
  } catch (error) {
    if (error instanceof RelevanError) {
      return json({ message: error.message }, error.status >= 400 ? error.status : 502);
    }
    throw error;
  }
}

/** Sends the clicks and conversions of InstantSearch to Relevan as production feedback. */
export async function feedbackRoute(
  context: RouteContext,
  request: Request,
  body: Record<string, unknown>,
): Promise<Response> {
  const indexName = typeof body["indexName"] === "string" ? body["indexName"] : "";
  if (!context.indexes.includes(indexName)) {
    return json({ message: `The index ${JSON.stringify(indexName)} takes no feedback here.` }, 403);
  }
  const { cookies, ids } = await idsOf(context, request, body);
  const events = readFeedbackEvents(body["events"]).filter(
    (event) => event.actionName === "click" || context.browserConversions,
  );
  const clicks: StoredClick[] = [];
  const settled = await Promise.allSettled(
    events.map(async (event) => {
      if (event.actionName === "click") {
        const { queryId, objectId, position } = event;
        clicks.push({ objectId, queryId });
        await context.client.click(indexName, { queryId, objectId, position, ...ids });
        return;
      }
      const { actionName: _conversion, ...conversion } = event;
      await context.client.conversion(indexName, { ...conversion, ...ids });
    }),
  );
  for (const result of settled) {
    if (result.status === "rejected") {
      context.warn(`Relevan did not take a feedback event: ${String(result.reason)}`);
    }
  }
  const setCookies =
    context.cookies && clicks.length > 0
      ? [
          serializeCookie(
            CLICKS_COOKIE,
            clicksCookieValue(readClicks(cookies), clicks),
            isSecure(request),
          ),
        ]
      : [];
  const accepted = settled.filter((result) => result.status === "fulfilled").length;
  return json({ accepted }, 202, setCookies);
}
