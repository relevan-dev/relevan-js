// The two ways the adapter reaches Relevan: the server handler, or the public
// routes with a publishable key.

import type { RelevanClient } from "@relevan-dev/client";

import type { AlgoliaFacetSearchResult, AlgoliaResult } from "./algolia-response.js";
import type { EndpointOptions } from "./instantsearch.js";

import { readQueries } from "./algolia-request.js";
import {
  type FilterValues,
  type FilterValuesQuery,
  type MultiSearchAnswer,
  type SearchBackend,
  answerQueries,
  createValuesDebounce,
} from "./backend.js";
import { type WireFeedbackEvent, endpointSink, publicSink } from "./feedback.js";
import { INTEGRATION_HEADER_VALUE } from "./integration.js";

const SESSION_KEY = "relevan:instantsearch:session";

function readSession(): string | undefined {
  try {
    return sessionStorage.getItem(SESSION_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeSession(sessionId: string): void {
  try {
    sessionStorage.setItem(SESSION_KEY, sessionId);
  } catch {
    // The session id is then kept for this page only.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function isResult(value: unknown): value is AlgoliaResult | AlgoliaFacetSearchResult {
  return isRecord(value) && (Array.isArray(value["hits"]) || Array.isArray(value["facetHits"]));
}

/** Posts search and feedback requests to the server handler. */
export function endpointTransport(options: EndpointOptions) {
  const doFetch = options.fetch ?? (async (input, init) => fetch(input, init));
  let sessionId = readSession();
  const headers = {
    "content-type": "application/json",
    "x-relevan-integration": INTEGRATION_HEADER_VALUE,
  };

  async function search(requests: unknown): Promise<MultiSearchAnswer> {
    const body = { action: "search", requests, ...(sessionId === undefined ? {} : { sessionId }) };
    const response = await doFetch(options.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const answer = await readJson(response);
    if (!response.ok || !isRecord(answer) || !Array.isArray(answer["results"])) {
      const message =
        isRecord(answer) && typeof answer["message"] === "string" ? answer["message"] : "";
      throw new Error(message || `Relevan search failed with HTTP ${String(response.status)}`);
    }
    const nextSession = answer["sessionId"];
    if (typeof nextSession === "string" && nextSession !== sessionId) {
      sessionId = nextSession;
      writeSession(nextSession);
    }
    return {
      results: answer["results"].filter(isResult),
      ...(typeof nextSession === "string" ? { sessionId: nextSession } : {}),
    };
  }

  function postFeedback(indexName: string, events: WireFeedbackEvent[]): void {
    const body = {
      action: "feedback",
      indexName,
      events,
      ...(sessionId === undefined ? {} : { sessionId }),
    };
    // A keepalive fetch outlives the page, as a click often leaves it.
    void (async () => {
      try {
        await doFetch(options.endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          keepalive: true,
        });
      } catch {
        // A lost event must not break the page.
      }
    })();
  }

  return { search, sink: endpointSink(postFeedback) };
}

/** Answers InstantSearch in the browser, with a publishable key. */
export function clientTransport(
  client: RelevanClient,
  warn: (message: string) => void,
  facetDebounceMs?: number,
) {
  const otherIndex = (indexName: string) => {
    if (indexName === client.location.indexName) {
      return false;
    }
    warn(`The publishable key searches the index ${client.location.indexName}, not ${indexName}.`);
    return true;
  };
  const noValues: FilterValues = { count: 0, fields: {}, ranges: {} };
  const backend: SearchBackend = {
    search: async (indexName, request) =>
      otherIndex(indexName) ? undefined : client.search(request),
    ...(client.filterValues === undefined
      ? {}
      : {
          filterValues: async (indexName: string, request: FilterValuesQuery) =>
            otherIndex(indexName) || client.filterValues === undefined
              ? noValues
              : client.filterValues(request),
        }),
    debounce: createValuesDebounce(facetDebounceMs),
    warn,
  };
  return {
    search: async (requests: unknown) => answerQueries(readQueries(requests), backend),
    sink: publicSink(client, warn),
  };
}
